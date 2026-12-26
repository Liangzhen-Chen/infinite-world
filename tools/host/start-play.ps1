param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$gameRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$gameProcess = $null
$launchLock = $null
try {
    $saveFolder = Join-Path $gameRoot 'saves'
    New-Item -ItemType Directory -Force -Path $saveFolder | Out-Null
    try {
        $launchLock = [System.IO.File]::Open((Join-Path $saveFolder 'playing.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch {
        throw '游戏已经在另一个启动窗口里运行了。请回到那个窗口，或先关掉它再重开。'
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
    $env:PORT = '0'
    $env:IF_SAVE_ROOT = $saveFolder
    Write-Host '正在打开无限原野，请稍等。'
    $gameProcess = Start-Process -FilePath $gameNode -ArgumentList 'tools/host/serve.mjs' -WorkingDirectory $gameRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $hostLog -RedirectStandardError $hostError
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
    if (-not $NoBrowser) { Start-Process -FilePath $ready }
    $gameProcess.WaitForExit()
    if ($gameProcess.ExitCode -ne 0) { throw '游戏运行中断了。请重新双击启动，再在游戏里读取已保存的进度。' }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    if ($gameProcess) {
        $gameProcess.Refresh()
        if (-not $gameProcess.HasExited) { Stop-Process -Id $gameProcess.Id -ErrorAction SilentlyContinue }
    }
    if ($launchLock) { $launchLock.Dispose() }
}
