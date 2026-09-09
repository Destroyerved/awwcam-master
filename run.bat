@echo off
setlocal enabledelayedexpansion
title Awwcam - Analog Viewfinder Camera System

:: Always change directory to this script's folder
cd /d "%~dp0"

echo.
echo  ==============================================================
echo    AWWCAM  ^|  Analog Film Simulation ^& Viewfinder Camera
echo  ==============================================================
echo.

:: Check Node.js installation
where node >nul 2>nul
if %ERRORLEVEL% neq 0 goto :NoNode

:: Check npm installation
where npm >nul 2>nul
if %ERRORLEVEL% neq 0 goto :NoNpm

:: Check if dependencies are installed
if not exist "node_modules\" goto :InstallDeps

:StartApp
echo [STARTING] Launching Awwcam on http://localhost:5173 ...
echo [INFO] Opening in your default browser. Keep this window open.
echo [INFO] Press Ctrl+C in this window to stop the server.
echo.

call npm.cmd run dev
if %ERRORLEVEL% neq 0 goto :ServerError
goto :End

:InstallDeps
echo [INFO] First-time setup: Installing project dependencies...
call npm.cmd install
if %ERRORLEVEL% neq 0 goto :InstallError
echo [OK] Dependencies installed successfully.
echo.
goto :StartApp

:NoNode
echo [ERROR] Node.js is not found in your system PATH.
echo Please download and install Node.js from https://nodejs.org/
echo After installing, restart your terminal or double-click run.bat again.
echo.
pause
exit /b 1

:NoNpm
echo [ERROR] npm is not found in your system PATH.
echo Please check your Node.js installation.
echo.
pause
exit /b 1

:InstallError
echo.
echo [ERROR] Failed to install npm dependencies.
echo Please check your internet connection and permissions.
echo.
pause
exit /b 1

:ServerError
echo.
echo [ERROR] Development server stopped or encountered an error.
echo.
pause
exit /b 1

:End
