@echo off
REM ============================================================
REM  Construye el ejecutable de ATLAS para Windows (ATLAS.exe)
REM  Requisito: tener Python 3.9+ instalado (https://python.org)
REM ============================================================
echo Instalando PyInstaller...
python -m pip install pyinstaller

echo.
echo Compilando ATLAS.exe ...
python -m PyInstaller --onefile --name ATLAS --noconfirm --clean ^
  --add-data "index.html;." ^
  --add-data "style.css;." ^
  --add-data "js;js" ^
  --add-data "data;data" ^
  --add-data "libs;libs" ^
  servir.py

echo.
echo Listo. El ejecutable esta en:  dist\ATLAS.exe
echo Ejecutalo con doble clic y se abrira el navegador en http://localhost:8000
pause
