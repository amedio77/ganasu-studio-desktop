@echo off
chcp 65001 >nul
title Ganasu Studio - Release Build

echo ========================================
echo   Ganasu Studio Release Build
echo ========================================
echo.

cd /d "%~dp0.."

echo [1/3] Installing dependencies...
call npm install
if errorlevel 1 (
    echo ERROR: npm install failed
    pause
    exit /b 1
)

echo.
echo [2/3] Type checking...
call npm run typecheck
if errorlevel 1 (
    echo ERROR: TypeScript check failed
    pause
    exit /b 1
)

echo.
echo [3/3] Building Windows release...
call npm run build:win
if errorlevel 1 (
    echo ERROR: Build failed
    pause
    exit /b 1
)

echo.
echo ========================================
echo   Build Complete!
echo ========================================
echo.
echo Output files:
echo   - release\Ganasu Studio Setup *.exe (Installer)
echo   - release\win-unpacked\Ganasu Studio.exe (Portable)
echo.
echo Run 'run-release.bat' to launch the app
echo.
pause
