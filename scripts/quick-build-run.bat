@echo off
chcp 65001 >nul
title Ganasu Studio - Quick Build and Run

echo ========================================
echo   Ganasu Studio - Quick Build ^& Run
echo ========================================
echo.

cd /d "%~dp0.."

echo [1/2] Building...
call npm run build:win
if errorlevel 1 (
    echo ERROR: Build failed
    pause
    exit /b 1
)

echo.
echo [2/2] Launching app...
start "" "release\win-unpacked\Ganasu Studio.exe"

echo.
echo ========================================
echo   App launched!
echo ========================================
timeout /t 3 >nul
