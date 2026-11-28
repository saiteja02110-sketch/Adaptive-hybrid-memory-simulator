@echo off
REM ============================================================
REM  Dependency checker / installer guide.
REM  To simply RUN the simulator you need nothing installed:
REM  double-click run.bat in the project root.
REM  The tools below are only needed to REBUILD from source.
REM ============================================================
setlocal
title Memory Simulator - Dependency Check

echo Checking build tools (only needed for rebuilding from source)...
echo.

where cmake >nul 2>nul && (echo [OK] CMake found:) && cmake --version | findstr /C:"cmake version"
if errorlevel 1 echo [MISSING] CMake - install from https://cmake.org/download/ ^(tick "Add CMake to PATH"^)

where g++ >nul 2>nul && (echo [OK] g++ found:) && g++ --version | findstr /C:"g++"
if errorlevel 1 (
    where cl >nul 2>nul && echo [OK] MSVC compiler found ^(Visual Studio Build Tools^)
    if errorlevel 1 echo [MISSING] C++ compiler - install MinGW-w64 from https://www.mingw-w64.org/ or Visual Studio Build Tools from https://visualstudio.microsoft.com/downloads/
)

where node >nul 2>nul && (echo [OK] Node.js found:) && node --version
if errorlevel 1 echo [MISSING] Node.js - install the LTS version from https://nodejs.org/

echo.
echo No paid services, cloud accounts or API keys are required.
echo The SQLite database (backend\simulator.db) is created automatically
echo on first launch - there is nothing to install for the database.
pause
endlocal
