@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto regular
py -3 launch_wifi.py %*
goto finish
:regular
where python >nul 2>nul
if errorlevel 1 goto missing
python launch_wifi.py %*
goto finish
:missing
echo Install Python 3.12 or newer from https://www.python.org/downloads/windows/ and run this again.
:finish
echo.
pause
