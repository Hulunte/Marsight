@echo off
setlocal

title MARSIGHT Launcher

echo ===============================
echo        Iniciando MARSIGHT
echo ===============================
echo.

REM =========================================================
REM Ir automaticamente a la carpeta donde esta este launcher
REM =========================================================
cd /d "%~dp0"

REM =========================================================
REM Verificar que exista server.py
REM =========================================================
if not exist "%~dp0server.py" (
    echo [ERROR] No se encontro server.py
    echo.
    pause
    exit /b 1
)

REM =========================================================
REM Verificar que exista el entorno virtual
REM =========================================================
if not exist "%~dp0env\Scripts\python.exe" (
    echo [ERROR] No se encontro el entorno virtual.
    echo.
    echo Para crearlo ejecuta:
    echo.
    echo     py -3.10 -m venv env
    echo     env\Scripts\activate
    echo     python -m pip install -r requirements.txt
    echo.
    pause
    exit /b 1
)

REM =========================================================
REM Activar entorno virtual
REM =========================================================
echo Activando entorno virtual...
call "%~dp0env\Scripts\activate.bat"

if errorlevel 1 (
    echo.
    echo [ERROR] No se pudo activar el entorno virtual.
    echo.
    pause
    exit /b 1
)

REM =========================================================
REM Mostrar version de Python
REM =========================================================
for /f "tokens=2" %%v in ('"%~dp0env\Scripts\python.exe" --version 2^>^&1') do set PYVERSION=%%v

echo Python detectado: %PYVERSION%
echo.

REM =========================================================
REM Iniciar splash si existe
REM =========================================================
if exist "%~dp0splash.ps1" (
    start "" powershell.exe -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0splash.ps1"
)

REM =========================================================
REM Iniciar servidor Flask
REM =========================================================
echo Iniciando servidor MARSIGHT...
echo.

start "MARSIGHT Server" "%COMSPEC%" /k ""%~dp0env\Scripts\python.exe" "%~dp0server.py""

echo Esperando inicializacion del servidor...

REM =========================================================
REM Esperar hasta que Flask responda
REM =========================================================
set /a attempts=0
set /a maxAttempts=30

:waitloop

timeout /t 2 /nobreak >nul

curl -s --connect-timeout 2 http://127.0.0.1:5000 >nul 2>&1

if not errorlevel 1 goto serverready

set /a attempts+=1

echo Esperando servidor... intento %attempts%/%maxAttempts%

if %attempts% GEQ %maxAttempts% goto servererror

goto waitloop

REM =========================================================
REM Servidor listo
REM =========================================================
:serverready

echo.
echo ===============================
echo   MARSIGHT iniciado correctamente
echo ===============================
echo.
echo Servidor:
echo http://127.0.0.1:5000
echo.

start "" "http://127.0.0.1:5000"

exit /b 0

REM =========================================================
REM Error al iniciar servidor
REM =========================================================
:servererror

echo.
echo ===============================
echo         ERROR DE INICIO
echo ===============================
echo.
echo El servidor no respondio despues de 60 segundos.
echo.
echo Revisa la ventana "MARSIGHT Server"
echo para ver el mensaje de error.
echo.
pause

exit /b 1