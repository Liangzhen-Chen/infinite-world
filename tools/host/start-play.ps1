param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$gameRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$gameProcess = $null
$launchLock = $null
$outputStream = $null
$errorStream = $null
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
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;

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
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(IntPtr job, int infoClass, ref ExtendedLimits info, uint length);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    // An unnamed, non-inheritable handle belongs only to this launcher process.
    // Keep it open until Windows closes the launcher's handles, including on X or TerminateProcess.
    private static IntPtr job;
    public static void BindLauncher() {
        job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        var limits = new ExtendedLimits();
        limits.BasicLimitInformation.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (!SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(limits)) ||
            !AssignProcessToJobObject(job, Process.GetCurrentProcess().Handle)) {
            int error = Marshal.GetLastWin32Error();
            CloseHandle(job);
            job = IntPtr.Zero;
            throw new Win32Exception(error);
        }
        // Children inherit membership at creation, with no start-then-assign race.
        // Do not close the handle here: the launcher is itself a job member.
    }
}
'@
    [PlayProcessJob]::BindLauncher()
    $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = $gameNode
    $startInfo.Arguments = 'tools/host/serve.mjs'
    $startInfo.WorkingDirectory = $gameRoot
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $false
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.EnvironmentVariables['PORT'] = '0'
    $startInfo.EnvironmentVariables['IF_SAVE_ROOT'] = $saveFolder
    $outputStream = [System.IO.FileStream]::new($hostLog, 'Create', 'Write', 'ReadWrite', 1, $true)
    $errorStream = [System.IO.FileStream]::new($hostError, 'Create', 'Write', 'ReadWrite', 1, $true)
    Write-Host '正在打开无限原野，请稍等。'
    $gameProcess = [System.Diagnostics.Process]::new()
    $gameProcess.StartInfo = $startInfo
    if (-not $gameProcess.Start()) { throw '游戏启动失败。请保留 saves 文件夹里的启动记录。' }
    $outputCopy = $gameProcess.StandardOutput.BaseStream.CopyToAsync($outputStream)
    $errorCopy = $gameProcess.StandardError.BaseStream.CopyToAsync($errorStream)
    $ready = $null
    $deadline = [DateTime]::UtcNow.AddSeconds(90)
    while ([DateTime]::UtcNow -lt $deadline) {
        $gameProcess.Refresh()
        if ($gameProcess.HasExited) { throw '游戏没有正常启动。请保留 saves 文件夹里的启动记录，交给制作者排查。' }
        if (Test-Path -LiteralPath $hostLog) {
            $line = Get-Content -LiteralPath $hostLog -Encoding UTF8 | Select-Object -First 1
            if ($line) {
                try { $ready = ($line | ConvertFrom-Json).ready } catch { }
                if ($ready) { break }
            }
        }
        Start-Sleep -Milliseconds 250
    }
    if (-not $ready) { throw '游戏打开得太慢了。请关闭这个窗口后重试，并保留 saves 文件夹里的启动记录。' }
    Write-Host "游戏已打开：$ready"
    Write-Host '请保留这个窗口。退出前先在游戏里保存进度，再关掉这个窗口。'
    if (-not $NoBrowser) {
        # Ask the desktop shell to open the browser outside the game's process job.
        $desktopShell = New-Object -ComObject Shell.Application
        try { $desktopShell.ShellExecute($ready) } finally { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($desktopShell) }
    }
    while (-not $gameProcess.WaitForExit(250)) { }
    if ($gameProcess.ExitCode -ne 0) { throw '游戏运行中断了。请重新双击启动，再在游戏里读取已保存的进度。' }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    if ($gameProcess) {
        $gameProcess.Refresh()
        if (-not $gameProcess.HasExited) { Stop-Process -Id $gameProcess.Id -ErrorAction SilentlyContinue }
        $gameProcess.Dispose()
    }
    if ($outputStream) { $outputStream.Dispose() }
    if ($errorStream) { $errorStream.Dispose() }
    if ($launchLock) { $launchLock.Dispose() }
}
