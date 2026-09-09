<#
.SYNOPSIS
    Awwcam - Analog Viewfinder Camera System Launcher
.DESCRIPTION
    Launches the Awwcam application development server and opens it in your default browser.
.PARAMETER Mode
    Optional mode: 'dev' (default), 'test', 'build', 'preview', or 'menu'.
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('dev', 'test', 'build', 'preview', 'menu', '')]
    [string]$Mode = 'dev'
)

# Robustly determine script directory and set location
$ScriptDir = $PSScriptRoot
if (-not $ScriptDir) {
    if ($MyInvocation.MyCommand.Path) {
        $ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    } else {
        $ScriptDir = "c:\Users\mehul\Desktop\Meow\Awwcam"
    }
}
if (Test-Path $ScriptDir) {
    Set-Location $ScriptDir
}

# Safe console configuration
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
try { $Host.UI.RawUI.WindowTitle = "Awwcam - Analog Viewfinder Camera" } catch {}

Write-Host ""
Write-Host " ==============================================================" -ForegroundColor Cyan
Write-Host "   AWWCAM | Analog Film Simulation & Viewfinder Camera" -ForegroundColor White
Write-Host " ==============================================================" -ForegroundColor Cyan
Write-Host ""

# Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not found in your system PATH." -ForegroundColor Red
    Write-Host "Please install Node.js (v18+) from https://nodejs.org/" -ForegroundColor Yellow
    Read-Host "Press Enter to exit..."
    exit 1
}

# Check node_modules
if (-not (Test-Path "node_modules")) {
    Write-Host "[INFO] Installing dependencies (first-time setup)..." -ForegroundColor Yellow
    & cmd.exe /c npm.cmd install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Failed to install dependencies." -ForegroundColor Red
        Read-Host "Press Enter to exit..."
        exit 1
    }
    Write-Host "[OK] Dependencies installed successfully.`n" -ForegroundColor Green
}

# Interactive menu if requested
if ($Mode -eq 'menu') {
    Write-Host "Select a run option:" -ForegroundColor White
    Write-Host " [1] Launch Camera App in Browser (Dev Server)" -ForegroundColor Green
    Write-Host " [2] Run Full Automated Test Suite (Vitest)" -ForegroundColor Cyan
    Write-Host " [3] Build & Preview Production Bundle" -ForegroundColor Yellow
    Write-Host " [4] Exit" -ForegroundColor DarkGray
    Write-Host ""

    $choice = Read-Host "Enter option [1-4] (default: 1)"
    switch ($choice) {
        "2" { $Mode = 'test' }
        "3" { $Mode = 'preview' }
        "4" { exit 0 }
        default { $Mode = 'dev' }
    }
}

# Execute selected mode
try {
    switch ($Mode) {
        'test' {
            Write-Host "[TEST] Running Vitest test suite..." -ForegroundColor Cyan
            & cmd.exe /c npx.cmd vitest run
        }
        'build' {
            Write-Host "[BUILD] Building production bundle..." -ForegroundColor Yellow
            & cmd.exe /c npm.cmd run build
        }
        'preview' {
            Write-Host "[BUILD] Building production bundle..." -ForegroundColor Yellow
            & cmd.exe /c npm.cmd run build
            if ($LASTEXITCODE -eq 0) {
                Write-Host "[PREVIEW] Starting production preview on http://localhost:4173 ..." -ForegroundColor Green
                & cmd.exe /c npx.cmd vite preview --open
            }
        }
        default {
            Write-Host "[STARTING] Launching Awwcam on http://localhost:5173 ..." -ForegroundColor Green
            Write-Host "[INFO] Opening in default browser. Press Ctrl+C to stop.`n" -ForegroundColor DarkGray
            & cmd.exe /c npm.cmd run dev
        }
    }
}
catch {
    Write-Host "`n[ERROR] An error occurred: $_" -ForegroundColor Red
    Read-Host "Press Enter to exit..."
}
