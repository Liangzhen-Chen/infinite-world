param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$gameRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$gameProcess = $null
$launchLock = $null
try {
    $saveFolder = Join-Path $gameRoot 'saves'
    try {
        [System.IO.Directory]::CreateDirectory($saveFolder) | Out-Null
        $launchLock = [System.IO.File]::Open((Join-Path $saveFolder 'playing.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch [System.IO.IOException] {
        if (($_.Exception.GetBaseException().HResult -band 0xffff) -in @(32, 33)) {
            throw '游戏已经在另一个启动窗口里运行了。请回到那个窗口，或先关掉它再重开。'
        }
        throw '无法在游戏文件夹中保存进度。请把游戏完整解压到可写的位置，并检查磁盘空间。'
    } catch {
        throw '无法在游戏文件夹中保存进度。请把游戏完整解压到你有写入权限的位置。'
    }
    $gameNode = Join-Path $gameRoot 'runtime/node.exe'
    if (-not (Test-Path -LiteralPath $gameNode)) {
        $installed = Get-Command node.exe -ErrorAction SilentlyContinue
        if ($null -eq $installed) { throw '这份游戏缺少启动程序。请下载完整的 Windows 试玩包，解压后再双击启动。' }
        $gameNode = $installed.Source
    }
    foreach ($part in @('engine-rs/target/release/county.exe', 'engine-rs/target/day0/manifest.json', 'tools/host/serve.mjs')) {
        if (-not (Test-Path -LiteralPath (Join-Path $gameRoot $part))) {
            throw '这份游戏没有解压完整。请下载完整的 Windows 试玩包，先全部解压，再双击启动。'
        }
    }
    $hostLog = Join-Path $saveFolder 'startup.log'
    $hostError = Join-Path $saveFolder 'startup-error.log'
    Add-Type -TypeDefinition @'
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class PlayProcessJob {
    [StructLayout(LayoutKind.Sequential)]
    private struct BasicLimits {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct IoCounters {
        public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount;
        public ulong ReadTransferCount, WriteTransferCount, OtherTransferCount;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct ExtendedLimits {
        public BasicLimits BasicLimitInformation;
        public IoCounters IoInfo;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct SecurityAttributes {
        public int Length;
        public IntPtr Descriptor;
        [MarshalAs(UnmanagedType.Bool)] public bool InheritHandle;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StartupInfo {
        public int Size;
        public string Reserved, Desktop, Title;
        public uint X, Y, XSize, YSize, XCountChars, YCountChars, FillAttribute, Flags;
        public ushort ShowWindow, ReservedSize;
        public IntPtr ReservedBytes, StdInput, StdOutput, StdError;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct StartupInfoEx {
        public StartupInfo Startup;
        public IntPtr AttributeList;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInfo {
        public IntPtr Process, Thread;
        public uint ProcessId, ThreadId;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(IntPtr job, int infoClass, ref ExtendedLimits info, uint length);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateFile(string path, uint access, uint share, ref SecurityAttributes attributes,
        uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, uint flags, ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute,
        IntPtr value, IntPtr size, IntPtr previous, IntPtr returned);
    [DllImport("kernel32.dll")]
    private static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateProcess(string application, StringBuilder command, IntPtr processAttributes,
        IntPtr threadAttributes, bool inheritHandles, uint flags, IntPtr environment, string directory,
        ref StartupInfoEx startup, out ProcessInfo process);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll")]
    private static extern bool TerminateProcess(IntPtr process, uint exitCode);
    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    // An unnamed, non-inheritable handle belongs only to this launcher process.
    // Keep it open until Windows closes the launcher's handles, including on X or TerminateProcess.
    private static IntPtr job;
    private static Exception Failure(string message) {
        return new InvalidOperationException(message + "（错误码 " + Marshal.GetLastWin32Error() + "）。");
    }
    public static void Close() {
        if (job != IntPtr.Zero) { CloseHandle(job); job = IntPtr.Zero; }
    }
    public static Process Start(string node, string root, string saves, string output, string error) {
        IntPtr inputHandle = IntPtr.Zero, outputHandle = IntPtr.Zero, errorHandle = IntPtr.Zero;
        IntPtr list = IntPtr.Zero, handles = IntPtr.Zero, environment = IntPtr.Zero;
        bool initialized = false;
        var child = new ProcessInfo();
        Process tracked = null;
        try {
            job = CreateJobObject(IntPtr.Zero, null);
            if (job == IntPtr.Zero) throw Failure("无法建立游戏的退出清理，请关闭启动窗口后重试");
            var limits = new ExtendedLimits();
            limits.BasicLimitInformation.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
            if (!SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(limits)))
                throw Failure("无法设置游戏的退出清理，请关闭启动窗口后重试");

            var attributes = new SecurityAttributes();
            attributes.Length = Marshal.SizeOf(attributes);
            attributes.InheritHandle = true;
            inputHandle = CreateFile("NUL", 0x80000000, 7, ref attributes, 3, 0x80, IntPtr.Zero);
            outputHandle = CreateFile(output, 0x40000000, 7, ref attributes, 2, 0x80, IntPtr.Zero);
            errorHandle = CreateFile(error, 0x40000000, 7, ref attributes, 2, 0x80, IntPtr.Zero);
            if (inputHandle == new IntPtr(-1) || outputHandle == new IntPtr(-1) || errorHandle == new IntPtr(-1))
                throw Failure("无法写入启动记录，请检查游戏文件夹的写入权限和磁盘空间");

            IntPtr size = IntPtr.Zero;
            InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref size);
            list = Marshal.AllocHGlobal(size);
            if (!InitializeProcThreadAttributeList(list, 1, 0, ref size))
                throw Failure("无法准备安全的游戏启动，请关闭启动窗口后重试");
            initialized = true;
            handles = Marshal.AllocHGlobal(3 * IntPtr.Size);
            Marshal.WriteIntPtr(handles, 0, inputHandle);
            Marshal.WriteIntPtr(handles, IntPtr.Size, outputHandle);
            Marshal.WriteIntPtr(handles, 2 * IntPtr.Size, errorHandle);
            // Only these standard handles are inherited; the job and save lock stay in the launcher.
            if (!UpdateProcThreadAttribute(list, 0, new IntPtr(0x20002), handles,
                new IntPtr(3 * IntPtr.Size), IntPtr.Zero, IntPtr.Zero))
                throw Failure("无法隔离游戏的启动记录，请关闭启动窗口后重试");

            var variables = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (DictionaryEntry entry in Environment.GetEnvironmentVariables())
                variables[(string)entry.Key] = (string)entry.Value;
            variables["PORT"] = "0";
            variables["IF_SAVE_ROOT"] = saves;
            var block = new StringBuilder();
            foreach (var entry in variables) block.Append(entry.Key).Append('=').Append(entry.Value).Append('\0');
            environment = Marshal.StringToHGlobalUni(block.Append('\0').ToString());
            var startup = new StartupInfoEx();
            startup.Startup.Size = Marshal.SizeOf(startup);
            startup.Startup.Flags = 0x100; // STARTF_USESTDHANDLES
            startup.Startup.StdInput = inputHandle;
            startup.Startup.StdOutput = outputHandle;
            startup.Startup.StdError = errorHandle;
            startup.AttributeList = list;
            // CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT | EXTENDED_STARTUPINFO_PRESENT
            if (!CreateProcess(node, new StringBuilder("\"" + node + "\" tools/host/serve.mjs --trace-dir playtest-logs"),
                IntPtr.Zero, IntPtr.Zero, true, 0x80404, environment, root, ref startup, out child))
                throw Failure("游戏启动失败，请保留 saves 文件夹里的启动记录");
            if (!AssignProcessToJobObject(job, child.Process))
                throw Failure("无法绑定游戏的退出清理，游戏已停止，请关闭启动窗口后重试");
            tracked = Process.GetProcessById((int)child.ProcessId);
            tracked.EnableRaisingEvents = true;
            // Node cannot execute or spawn county until it belongs to the game job.
            if (ResumeThread(child.Thread) == uint.MaxValue)
                throw Failure("无法继续启动游戏，请关闭启动窗口后重试");
            return tracked;
        } catch {
            if (child.Process != IntPtr.Zero) TerminateProcess(child.Process, 1);
            if (tracked != null) tracked.Dispose();
            Close();
            throw;
        } finally {
            if (child.Thread != IntPtr.Zero) CloseHandle(child.Thread);
            if (child.Process != IntPtr.Zero) CloseHandle(child.Process);
            foreach (IntPtr handle in new[] { inputHandle, outputHandle, errorHandle })
                if (handle != IntPtr.Zero && handle != new IntPtr(-1)) CloseHandle(handle);
            if (initialized) DeleteProcThreadAttributeList(list);
            if (list != IntPtr.Zero) Marshal.FreeHGlobal(list);
            if (handles != IntPtr.Zero) Marshal.FreeHGlobal(handles);
            if (environment != IntPtr.Zero) Marshal.FreeHGlobal(environment);
        }
    }
}
'@
    Write-Host '正在打开无限原野，请稍等。'
    $gameProcess = [PlayProcessJob]::Start($gameNode, $gameRoot, $saveFolder, $hostLog, $hostError)
    $ready = $null
    $deadline = [DateTime]::UtcNow.AddSeconds(90)
    while ([DateTime]::UtcNow -lt $deadline) {
        $gameProcess.Refresh()
        if ($gameProcess.HasExited) { throw '游戏没有正常启动。请保留 saves 文件夹里的启动记录，交给制作者排查。' }
        if (Test-Path -LiteralPath $hostLog) {
            $line = Get-Content -LiteralPath $hostLog -Encoding UTF8 | Select-Object -First 1
            if ($line) {
                try { $startup = $line | ConvertFrom-Json; $ready = $startup.ready } catch { }
                if ($ready) { break }
            }
        }
        Start-Sleep -Milliseconds 250
    }
    if (-not $ready) { throw '游戏打开得太慢了。请关闭这个窗口后重试，并保留 saves 文件夹里的启动记录。' }
    Write-Host "游戏已打开：$ready"
    if ($startup.trace) {
        Write-Host "本次试玩会自动记在 $($startup.trace).md 和 $($startup.trace).jsonl"
    } else {
        Write-Host '这次没能打开试玩日志，仍可正常游玩。'
    }
    Write-Host '请保留这个窗口。退出前先在游戏里保存进度，再关掉这个窗口。'
    if (-not $NoBrowser) {
        # The launcher is outside the game job, so a cold browser does not inherit it.
        Start-Process $ready
    }
    while (-not $gameProcess.WaitForExit(250)) { }
    if ($gameProcess.ExitCode -ne 0) { throw '游戏运行中断了。请重新双击启动，再在游戏里读取已保存的进度。' }
} catch {
    Write-Host $_.Exception.GetBaseException().Message -ForegroundColor Red
    exit 1
} finally {
    if ('PlayProcessJob' -as [type]) { [PlayProcessJob]::Close() }
    if ($gameProcess) { $gameProcess.Dispose() }
    if ($launchLock) { $launchLock.Dispose() }
}
