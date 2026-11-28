@echo off
REM ============================================================
REM  Adaptive Hybrid Paging and Segmentation Memory Simulator
REM  One-click launcher: starts the C++ backend (which also
REM  serves the built frontend) and opens it in your browser.
REM  No compiler or Node.js is needed for this launcher - it
REM  uses the prebuilt backend in backend\prebuilt and the
REM  prebuilt frontend in frontend\dist.
REM ============================================================
setlocal
cd /d "%~dp0"
title Memory Simulator Launcher

set "PORT=8080"
set "SIM_STATIC=%~dp0frontend\dist"
set "SIM_DB=%~dp0backend\simulator.db"

if not exist "backend\prebuilt\sim_server.exe" (
    echo [ERROR] backend\prebuilt\sim_server.exe not found.
    echo To build it from source, install CMake and a C++ compiler
    echo ^(MinGW-w64 or Visual Studio Build Tools^), then run scripts\build.bat.
    pause
    exit /b 1
)

if not exist "frontend\dist\index.html" (
    echo [ERROR] frontend\dist\index.html not found - the frontend is not built.
    echo If Node.js is installed, run scripts\build.bat to build it.
    pause
    exit /b 1
)

echo Starting the C++ simulation backend on http://localhost:%PORT% ...
start "Memory Simulator Backend" /min "backend\prebuilt\sim_server.exe"

REM Give the backend a moment to start listening.
ping -n 3 127.0.0.1 >nul

echo Opening the simulator in your default browser...
start "" "http://localhost:%PORT%"

echo.
echo The simulator is running at http://localhost:%PORT%
echo Keep the minimized "Memory Simulator Backend" window open while you work.
echo Close that window to stop the server.
pause
endlocal
