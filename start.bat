@echo off
rem OpusMC launcher: prepares the game package if needed, serves it, opens the browser.
chcp 65001 >nul 2>nul
setlocal
cd /d "%~dp0"

set "PY="
for %%C in (py python python3) do if not defined PY (
    where %%C >nul 2>nul && set "PY=%%C"
)

if defined PY goto run

echo.
echo  [!] Python 3 not found. Install it first: https://www.python.org/downloads/
echo.
pause
exit /b 1

:run
%PY% "%~dp0start.py" %*
set "RC=%errorlevel%"
if "%RC%"=="0" goto end
rem Ctrl+C closing the server returns -1073741510, which is a normal exit
if "%RC%"=="-1073741510" goto end
echo.
echo  Launcher exited with code %RC%. Press any key to close.
pause >nul

:end
endlocal
