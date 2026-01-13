@echo off
chcp 65001 >nul
title Ganasu Studio - Run Release

echo ========================================
echo   Ganasu Studio - Run Release
echo ========================================
echo.

cd /d "%~dp0.."

set "APP_EXE=release\win-unpacked\Ganasu Studio.exe"

if not exist "%APP_EXE%" (
    echo ERROR: Release build not found!
    echo.
    echo Please run build-release.bat first.
    echo.
    pause
    exit /b 1
)

echo Starting Ganasu Studio...
echo.
start "" "%APP_EXE%"
echo App launched successfully!
echo.
timeout /t 2 >nul
