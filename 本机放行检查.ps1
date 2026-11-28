# 本机测试放行前必跑（CLAUDE.md 第 5 节；亮圳 11-28 14:48：「可以跑多个，要看着内存动态，我在干别的事就别占用，别让我打游戏卡死」，李白定执行口径）。
# 用法：powershell -NoProfile -File 本机放行检查.ps1 -Kind precommit|test
# 退出码 0 = 可放行；1 = 排队等；2 = 内存已低于下限，应停掉最新启动的那个测试进程（输出其 PID）。
param([ValidateSet('precommit', 'test')][string]$Kind = 'test')
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$KeepFreeGB = 10      # 放行后预计仍须留的空闲内存
$StopBelowGB = 6      # 低于此值停掉最新的测试进程
$CostGB = @{ precommit = 1.8; test = 1.0 }[$Kind]
$IdleMinutes = 5      # 最近这么多分钟内有键鼠操作即视为有人在用
$GamePathPattern = '\\steamapps\\common\\|\\Epic Games\\|\\Riot Games\\|\\GOG Galaxy\\Games\\|\\Battle\.net\\|\\XboxGames\\'
$TestCmdPattern = 'commit-hook|pre-push|run\.mjs|--test|build-grid'

Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class IdleProbe {
  [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO p);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  public static uint ForegroundPid() { uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid); return pid; }
  public static double IdleSeconds() {
    var i = new LASTINPUTINFO(); i.cbSize = (uint)Marshal.SizeOf(i);
    if (!GetLastInputInfo(ref i)) return -1;
    return ((uint)Environment.TickCount - i.dwTime) / 1000.0;
  }
}
'@

$os = Get-CimInstance Win32_OperatingSystem
$freeGB = [math]::Round($os.FreePhysicalMemory / 1MB, 1)
$tests = @(Get-CimInstance Win32_Process -Filter "name='node.exe'" | Where-Object { $_.CommandLine -match $TestCmdPattern -and $_.CommandLine -notmatch 'use-largepages' })
# Steam 等平台客户端常开不算；游戏目录下的进程只有「窗口在最前」或「2 秒内占用超过 10% 单核」才算真在玩（常驻小工具不拦）。
$GameCpuShare = 0.10
$candidates = @(Get-Process | Where-Object { $_.Path -and $_.Path -match $GamePathPattern })
$fg = [IdleProbe]::ForegroundPid()
$cpu0 = @{}; foreach ($c in $candidates) { $cpu0[$c.Id] = $c.TotalProcessorTime.TotalSeconds }
if ($candidates.Count -gt 0) { Start-Sleep -Seconds 2 }
$games = @($candidates | Where-Object {
  $_.Refresh(); $busy = ($_.TotalProcessorTime.TotalSeconds - $cpu0[$_.Id]) / 2 -gt $GameCpuShare
  ($_.Id -eq $fg) -or $busy
})
$idle = [IdleProbe]::IdleSeconds()
$userActive = ($idle -ge 0 -and $idle -lt $IdleMinutes * 60)

"free=${freeGB}GB running=$($tests.Count) games=$($games.Count) idleSec=$([math]::Round($idle)) kind=$Kind cost=${CostGB}GB"
foreach ($t in $tests) { "  run pid=$($t.ProcessId) since=$($t.CreationDate) $($t.CommandLine.Substring(0, [Math]::Min(90, $t.CommandLine.Length)))" }
foreach ($c in $candidates) { "  gamedir $($c.ProcessName) pid=$($c.Id) playing=$($games.Id -contains $c.Id)" }

if ($freeGB -lt $StopBelowGB -and $tests.Count -gt 0) {
  $newest = $tests | Sort-Object CreationDate -Descending | Select-Object -First 1
  "STOP newest pid=$($newest.ProcessId)（空闲内存低于 ${StopBelowGB}GB）"; exit 2
}
if ($games.Count -gt 0) { 'WAIT 有游戏在跑，不新开本机测试'; exit 1 }
if ($userActive -and $tests.Count -ge 1) { 'WAIT 有人在用电脑，最多 1 个，已有在跑'; exit 1 }
if ($freeGB - $CostGB -lt $KeepFreeGB) { "WAIT 放行后空闲将低于 ${KeepFreeGB}GB"; exit 1 }
'ALLOW'; exit 0
