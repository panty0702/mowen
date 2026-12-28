@echo off
pushd "%~dp0"
if not exist node_modules\vinext\dist\cli.js (
  echo Install the dependencies with npm ci first.
  pause
  popd
  exit /b 1
)
echo Starting Mowen at http://127.0.0.1:5173/
echo Keep this window open while writing.
call npm run dev
popd
pause
