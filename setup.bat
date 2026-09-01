@echo off
setlocal

title MARSIGHT Setup

echo =========================================
echo          MARSIGHT - CONFIGURACION
echo =========================================
echo.

REM =========================================================
REM Ir automaticamente a la carpeta del proyecto
REM =========================================================
cd /d "%~dp0"

REM =========================================================
REM Verificar que exista requirements.txt
REM =========================================================
if not exist "%~dp0requirements.txt" (
    echo [ERROR] No se encontro requirements.txt
    echo.
    echo No es posible instalar las dependencias de MARSIGHT.
    echo.
    pause
    exit /b 1
)

REM =========================================================
REM Verificar que Python Launcher este disponible
REM =========================================================
where py >nul 2>&1

if errorlevel 1 (
    echo [ERROR] No se encontro el comando "py".
    echo.
    echo Instala Python 3.10 desde:
    echo https://www.python.org/
    echo.
    echo Durante la instalacion activa:
    echo "Add Python to PATH"
    echo.
    pause
    exit /b 1
)

REM =========================================================
REM Verificar Python 3.10
REM =========================================================
echo Buscando Python 3.10...

py -3.10 --version >nul 2>&1

if errorlevel 1 (
    echo.
    echo [ERROR] Python 3.10 no esta instalado.
    echo.
    echo MARSIGHT requiere Python 3.10.
    echo.
    echo Versiones de Python detectadas:
    echo.
    py -0p
    echo.
    echo Instala Python 3.10 y vuelve a ejecutar setup.bat.
    echo.
    pause
    exit /b 1
)

echo Python 3.10 encontrado:
py -3.10 --version
echo.

REM =========================================================
REM Verificar si el entorno virtual ya existe
REM =========================================================
if exist "%~dp0env\Scripts\python.exe" (
    echo Se encontro un entorno virtual existente.
    echo.

    "%~dp0env\Scripts\python.exe" --version

    echo.
    echo Se utilizara el entorno existente.
    goto install_dependencies
)

REM =========================================================
REM Crear entorno virtual
REM =========================================================
echo Creando entorno virtual...
echo.

py -3.10 -m venv "%~dp0env"

if errorlevel 1 (
    echo.
    echo [ERROR] No se pudo crear el entorno virtual.
    echo.
    pause
    exit /b 1
)

echo Entorno virtual creado correctamente.
echo.

REM =========================================================
REM Instalar dependencias
REM =========================================================
:install_dependencies

echo =========================================
echo Actualizando pip...
echo =========================================
echo.

"%~dp0env\Scripts\python.exe" -m pip install --upgrade pip

if errorlevel 1 (
    echo.
    echo [ERROR] No se pudo actualizar pip.
    echo.
    pause
    exit /b 1
)

echo.
echo =========================================
echo Instalando dependencias de MARSIGHT...
echo =========================================
echo.

"%~dp0env\Scripts\python.exe" -m pip install -r "%~dp0requirements.txt"

if errorlevel 1 (
    echo.
    echo =========================================
    echo       ERROR DE INSTALACION
    echo =========================================
    echo.
    echo Alguna dependencia no pudo instalarse.
    echo Revisa los mensajes anteriores.
    echo.
    pause
    exit /b 1
)

REM =========================================================
REM Verificar librerias principales
REM =========================================================
echo.
echo =========================================
echo Verificando componentes principales...
echo =========================================
echo.

"%~dp0env\Scripts\python.exe" -c "import flask; print('Flask:', flask.__version__)" 2>nul
"%~dp0env\Scripts\python.exe" -c "import cv2; print('OpenCV:', cv2.__version__)"
"%~dp0env\Scripts\python.exe" -c "import numpy; print('NumPy:', numpy.__version__)"
"%~dp0env\Scripts\python.exe" -c "import tensorflow as tf; print('TensorFlow:', tf.__version__)"

if errorlevel 1 (
    echo.
    echo [ADVERTENCIA] Una o mas librerias no pudieron verificarse.
    echo Revisa los mensajes anteriores.
    echo.
    pause
    exit /b 1
)

REM =========================================================
REM Configuracion terminada
REM =========================================================
echo.
echo =========================================
echo        MARSIGHT ESTA LISTO
echo =========================================
echo.
echo El entorno virtual fue configurado correctamente.
echo.
echo Para iniciar MARSIGHT ejecuta:
echo.
echo     launcher.bat
echo.
echo =========================================
echo.

pause
exit /b 0