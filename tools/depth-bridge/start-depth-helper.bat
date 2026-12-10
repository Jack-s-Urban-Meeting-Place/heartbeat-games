@echo off
rem Starts the depth helper for the games' camera mode (see README.md in this folder).
rem Start it BEFORE opening camera.html: while it runs, it owns the Orbbec Astra 2.
rem It uses its own Python in the "python" folder here if that's present (a complete copy, kept in this folder);
rem otherwise, the first time, it sets itself up (needs Python 3.13 or 3.14 and the internet).
rem Add  --show  after the file name below to see a window of the play zone and the people it finds.
cd /d "%~dp0"
if exist "python\python.exe" (
  "python\python.exe" depth_bridge.py %*
  pause
  exit /b
)
if not exist ".venv\Scripts\python.exe" (
  echo Setting up the depth helper for the first time...
  py -3.14 -m venv .venv 2>nul || py -3.13 -m venv .venv 2>nul
  if not exist ".venv\Scripts\python.exe" (
    echo.
    echo Couldn't find Python 3.13 or 3.14. Install Python 3.13 from python.org, then try again.
    pause
    exit /b 1
  )
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
)
".venv\Scripts\python.exe" depth_bridge.py %*
pause
