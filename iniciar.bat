@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if not errorlevel 1 (
  py servir.py
  goto :fin
)

where python >nul 2>nul
if not errorlevel 1 (
  python servir.py
  goto :fin
)

echo No se encontro Python 3.
echo Instalalo desde https://www.python.org/downloads/
echo y marca la opcion "Add Python to PATH".
pause
exit /b 1

:fin
if errorlevel 1 pause
