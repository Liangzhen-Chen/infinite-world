@echo off
chcp 65001 >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\host\start-play.ps1" %*
set "launchExit=%errorlevel%"
if not "%launchExit%"=="0" if /i not "%~1"=="-NoBrowser" pause
exit /b %launchExit%
