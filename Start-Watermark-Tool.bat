@echo off
setlocal
cd /d "%~dp0watermark_tool"

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 server.py
) else (
    python server.py
)

if errorlevel 1 (
    echo.
    echo Could not start the local photo watermark tool. Check that Python 3 is installed.
    pause
)
endlocal
