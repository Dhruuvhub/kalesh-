@echo off
setlocal
title Kalesh - Question library
cd /d "%~dp0" || goto failed
echo Starting the Kalesh question library...
where.exe node.exe >nul 2>nul
if not errorlevel 1 goto start
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "C:\nvm4w\nodejs\node.exe" set "PATH=C:\nvm4w\nodejs;%PATH%"
:start
node.exe "admin\server.mjs"
if not errorlevel 1 exit /b 0
:failed
echo The dashboard could not start. Check the error above.
pause
exit /b 1
