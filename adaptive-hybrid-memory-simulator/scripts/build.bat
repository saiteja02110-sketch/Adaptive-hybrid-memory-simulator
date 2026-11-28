@echo off
REM ============================================================
REM  Builds the C++ backend (CMake) and the React frontend (npm)
REM  from source. Only needed if you want to rebuild; the shipped
REM  run.bat uses the prebuilt backend and frontend.
REM  Requirements: CMake 3.16+, a C++20 compiler (MinGW-w64 or
REM  Visual Studio Build Tools), Node.js 18+.
REM ============================================================
setlocal
cd /d "%~dp0.."
title Memory Simulator - Build

where cmake >nul 2>nul
if errorlevel 1 (
    echo [ERROR] CMake not found on PATH. Install it from https://cmake.org/download/
    pause
    exit /b 1
)

echo === Building C++ backend ===
cmake -S backend -B backend\build -DCMAKE_BUILD_TYPE=Release
if errorlevel 1 ( echo Backend configure failed. & pause & exit /b 1 )
cmake --build backend\build --config Release
if errorlevel 1 ( echo Backend build failed. & pause & exit /b 1 )

REM Copy the freshly built server next to the prebuilt one.
if exist "backend\build\Release\sim_server.exe" (
    copy /Y "backend\build\Release\sim_server.exe" "backend\prebuilt\sim_server.exe" >nul
) else if exist "backend\build\sim_server.exe" (
    copy /Y "backend\build\sim_server.exe" "backend\prebuilt\sim_server.exe" >nul
)
echo Backend built: backend\prebuilt\sim_server.exe

echo === Building frontend ===
where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm not found on PATH. Install Node.js from https://nodejs.org/
    pause
    exit /b 1
)
cd frontend
call npm install
if errorlevel 1 ( echo npm install failed. & pause & exit /b 1 )
call npm run build
if errorlevel 1 ( echo Frontend build failed. & pause & exit /b 1 )
cd ..

echo.
echo Build complete. Run run.bat to start the simulator.
pause
endlocal
