@echo off
chcp 65001 >nul
title Ganasu Studio - Development

echo ========================================
echo   Ganasu Studio - Development Mode
echo ========================================
echo.

cd /d "%~dp0.."

echo Starting development server...
echo Press Ctrl+C to stop
echo.
call npm run dev
