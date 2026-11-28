@echo off
REM ============================================================
REM  Builds (if needed) and runs the C++ engine test suite.
REM ============================================================
setlocal
cd /d "%~dp0.."
title Memory Simulator - Tests

if not exist "backend\build" (
    echo Build folder not found - building first...
    call scripts\build.bat
)

cmake --build backend\build --config Release --target sim_tests
if errorlevel 1 ( echo Test build failed. & pause & exit /b 1 )

echo Running engine tests...
if exist "backend\build\Release\sim_tests.exe" (
    "backend\build\Release\sim_tests.exe"
) else (
    "backend\build\sim_tests.exe"
)
echo Exit code: %ERRORLEVEL%
pause
endlocal
