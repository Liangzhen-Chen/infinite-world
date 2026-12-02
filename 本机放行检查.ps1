# 本机测试放行前必跑（CLAUDE.md 第 4 节；亮圳 11-28 14:48：「可以跑多个，要看着内存动态」；11-29 02:34 起只看空闲内存，不再看游戏与键鼠，李白转）。
# 用法：powershell -NoProfile -File 本机放行检查.ps1 -Kind precommit|test
# 退出码 0 = 可放行；1 = 排队等；2 = 内存已低于下限，应停掉最新启动的那个测试进程（输出其 PID）。
# 阈值 6GB/3GB 出处：亮圳 2026-12-02 22:39 语音批复。
param([ValidateSet('precommit', 'test')][string]$Kind = 'test')
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$KeepFreeGB = 6       # 放行后预计仍须留的空闲内存
$StopBelowGB = 3      # 低于此值停掉最新的测试进程
$CostGB = @{ precommit = 0.2; test = 1.0 }[$Kind]
$TestCmdPattern = 'commit-hook|pre-push|run\.mjs|--test|build-grid'

$os = Get-CimInstance Win32_OperatingSystem
$freeGB = [math]::Round($os.FreePhysicalMemory / 1MB, 1)
$tests = @(Get-CimInstance Win32_Process -Filter "name='node.exe'" | Where-Object { $_.CommandLine -match $TestCmdPattern -and $_.CommandLine -notmatch 'use-largepages' })

"free=${freeGB}GB running=$($tests.Count) kind=$Kind cost=${CostGB}GB"
foreach ($t in $tests) { "  run pid=$($t.ProcessId) since=$($t.CreationDate) $($t.CommandLine.Substring(0, [Math]::Min(90, $t.CommandLine.Length)))" }

if ($freeGB -lt $StopBelowGB -and $tests.Count -gt 0) {
  $newest = $tests | Sort-Object CreationDate -Descending | Select-Object -First 1
  "STOP newest pid=$($newest.ProcessId)（空闲内存低于 ${StopBelowGB}GB）"; exit 2
}
if ($freeGB - $CostGB -lt $KeepFreeGB) { "WAIT 放行后空闲将低于 ${KeepFreeGB}GB"; exit 1 }
'ALLOW'; exit 0
