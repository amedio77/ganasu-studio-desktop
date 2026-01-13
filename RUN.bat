@echo off
chcp 65001 >nul

cd /d "%~dp0"

if exist "release\win-unpacked\Ganasu Studio.exe" (
    start "" "release\win-unpacked\Ganasu Studio.exe"
) else (
    echo Release build not found. Running build first...
    call npm run build:win
    if exist "release\win-unpacked\Ganasu Studio.exe" (
        start "" "release\win-unpacked\Ganasu Studio.exe"
    ) else (
        echo Build failed!
        pause
    )
)
