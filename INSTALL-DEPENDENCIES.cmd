@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22 first. & pause & exit /b 1)
where npm >nul 2>&1 || (echo npm is missing. Install Node.js first. & pause & exit /b 1)
echo Installing backend dependencies...
pushd backend
call npm ci --prefer-offline --no-audit --no-fund
if errorlevel 1 goto failed
popd
echo Installing frontend dependencies...
pushd frontend
call npm ci --prefer-offline --no-audit --no-fund
if errorlevel 1 goto failed
popd
echo Dependencies installed. Follow TEAM-SETUP.txt for PostgreSQL and running the app.
echo Run npm audit separately in each folder when online.
pause
exit /b 0
:failed
echo Installation failed. Check the npm output above.
pause
exit /b 1
