@echo off
rem Starts Wild Fruit's depth helper by hand (see README.md in this folder). At the studio the launcher does this.
rem Then open  http://localhost:8793/wild-fruit/wild-fruit.html  in Chrome.
rem Add  --show  after "depth_bridge.py" below to see a window of the play zone and the people it finds,
rem or  --pretend  to test the game with two made-up people and no camera.
rem
rem Which Python it uses (Orbbec's SDK must be installed in it):
rem   1. its own "python" folder here, if present (a complete copy of Python, kept in this folder);
rem   2. otherwise the Heartbeat Games' own copy (tools\depth-bridge\python, two folders up);
rem   3. otherwise, the first time, it sets one up (needs Python 3.13 or 3.14 from python.org, and the internet).
cd /d "%~dp0"
set PYTHON=
if exist "python\python.exe" set PYTHON=python\python.exe
if not defined PYTHON if exist "..\..\tools\depth-bridge\python\python.exe" set PYTHON=..\..\tools\depth-bridge\python\python.exe
if not defined PYTHON (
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
  set PYTHON=.venv\Scripts\python.exe
)
"%PYTHON%" depth_bridge.py %*
pause
