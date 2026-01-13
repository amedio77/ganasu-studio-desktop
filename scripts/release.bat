@echo off
chcp 65001 >nul
title Ganasu Studio - Release to GitHub

echo ========================================
echo   Ganasu Studio - GitHub Release
echo ========================================
echo.

cd /d "%~dp0.."

:: Check if gh CLI is installed
where gh >nul 2>&1
if errorlevel 1 (
    echo ERROR: GitHub CLI (gh) is not installed!
    echo.
    echo Install from: https://cli.github.com/
    echo.
    pause
    exit /b 1
)

:: Check if logged in to gh
gh auth status >nul 2>&1
if errorlevel 1 (
    echo ERROR: Not logged in to GitHub CLI!
    echo.
    echo Run: gh auth login
    echo.
    pause
    exit /b 1
)

:: Get current version
for /f "tokens=2 delims=:, " %%a in ('findstr /c:"\"version\"" package.json') do set CURRENT_VERSION=%%~a
echo Current version: %CURRENT_VERSION%
echo.

:: Ask for version bump type
echo Select version bump type:
echo   1. patch (1.1.3 -^> 1.1.4) - Bug fixes
echo   2. minor (1.1.3 -^> 1.2.0) - New features
echo   3. major (1.1.3 -^> 2.0.0) - Breaking changes
echo   4. custom - Enter version manually
echo   5. cancel - Exit
echo.
set /p BUMP_TYPE="Enter choice (1-5): "

if "%BUMP_TYPE%"=="5" exit /b 0
if "%BUMP_TYPE%"=="cancel" exit /b 0

:: Parse current version
for /f "tokens=1,2,3 delims=." %%a in ("%CURRENT_VERSION%") do (
    set MAJOR=%%a
    set MINOR=%%b
    set PATCH=%%c
)

:: Calculate new version
if "%BUMP_TYPE%"=="1" (
    set /a PATCH=%PATCH%+1
    set NEW_VERSION=%MAJOR%.%MINOR%.!PATCH!
)
if "%BUMP_TYPE%"=="2" (
    set /a MINOR=%MINOR%+1
    set NEW_VERSION=%MAJOR%.!MINOR!.0
)
if "%BUMP_TYPE%"=="3" (
    set /a MAJOR=%MAJOR%+1
    set NEW_VERSION=!MAJOR!.0.0
)
if "%BUMP_TYPE%"=="4" (
    set /p NEW_VERSION="Enter new version (e.g., 1.2.0): "
)

setlocal enabledelayedexpansion

:: Recalculate with delayed expansion
if "%BUMP_TYPE%"=="1" (
    set /a PATCH=%PATCH%+1
    set NEW_VERSION=%MAJOR%.%MINOR%.!PATCH!
)
if "%BUMP_TYPE%"=="2" (
    set /a MINOR=%MINOR%+1
    set NEW_VERSION=%MAJOR%.!MINOR!.0
)
if "%BUMP_TYPE%"=="3" (
    set /a MAJOR=%MAJOR%+1
    set NEW_VERSION=!MAJOR!.0.0
)

echo.
echo New version: !NEW_VERSION!
echo.
set /p CONFIRM="Proceed with release v!NEW_VERSION!? (y/n): "
if /i not "%CONFIRM%"=="y" (
    echo Cancelled.
    pause
    exit /b 0
)

echo.
echo [1/5] Updating version in package.json...
powershell -Command "(Get-Content package.json) -replace '\"version\": \"[^\"]+\"', '\"version\": \"!NEW_VERSION!\"' | Set-Content package.json"

echo [2/5] Installing dependencies...
call npm install
if errorlevel 1 goto :error

echo [3/5] Type checking...
call npm run typecheck
if errorlevel 1 goto :error

echo [4/5] Building Windows release...
call npm run build:win
if errorlevel 1 goto :error

echo [5/5] Creating GitHub Release...
set SETUP_FILE=release\Ganasu Studio Setup !NEW_VERSION!.exe

if not exist "!SETUP_FILE!" (
    echo ERROR: Setup file not found: !SETUP_FILE!
    goto :error
)

:: Create release notes
set /p RELEASE_NOTES="Enter release notes (or press Enter for default): "
if "!RELEASE_NOTES!"=="" set RELEASE_NOTES=Release v!NEW_VERSION!

:: Create GitHub release and upload
gh release create "v!NEW_VERSION!" "!SETUP_FILE!" --title "v!NEW_VERSION!" --notes "!RELEASE_NOTES!"
if errorlevel 1 goto :error

echo.
echo ========================================
echo   Release v!NEW_VERSION! Complete!
echo ========================================
echo.
echo GitHub Release: https://github.com/amedio77/ganasu-studio-desktop/releases/tag/v!NEW_VERSION!
echo.
echo Users will receive auto-update notification.
echo.

:: Commit version change
set /p COMMIT="Commit version change to git? (y/n): "
if /i "%COMMIT%"=="y" (
    git add package.json
    git commit -m "chore: bump version to !NEW_VERSION!"
    git push origin main
    echo Version change committed and pushed.
)

echo.
pause
exit /b 0

:error
echo.
echo ========================================
echo   ERROR: Release failed!
echo ========================================
echo.
pause
exit /b 1
