@echo off
echo ==============================================
echo   I Hate PDF - Iniciando servicios
echo ==============================================
echo.

REM Verificar Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python no encontrado. Instala Python 3.11+
    pause
    exit /b 1
)

REM Crear entorno virtual e instalar dependencias si no existe
if not exist "backend\venv" (
    echo [1/4] Creando entorno virtual Python...
    python -m venv backend\venv
)

echo [2/4] Instalando dependencias Python...
backend\venv\Scripts\pip install -r backend\requirements.txt --quiet

REM Instalar dependencias Node si falta
if not exist "node_modules" (
    echo [3/4] Instalando dependencias Node.js...
    npm install --silent
) else (
    echo [3/4] Dependencias Node.js OK.
)

echo [4/4] Iniciando servidores...
echo.
echo  Backend API : http://localhost:8000
echo  Frontend    : http://localhost:3000
echo.
echo ==============================================

REM Iniciar FastAPI en ventana separada
start "Backend - FastAPI :8000" cmd /k "cd /d "%~dp0backend" && venv\Scripts\uvicorn main:app --reload --port 8000"

REM Pequeña pausa para que el backend arranque primero
timeout /t 3 /nobreak >nul

REM Iniciar Next.js en ventana separada
start "Frontend - Next.js :3000" cmd /k "cd /d "%~dp0" && npm run dev"

echo.
echo Servidores iniciando en ventanas separadas.
echo Cuando esten listos, abre: http://localhost:3000
echo.
pause
