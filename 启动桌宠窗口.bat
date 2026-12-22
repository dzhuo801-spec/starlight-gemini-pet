@echo off
chcp 65001 >nul
set "PET_HTML=%~dp0app\pet-mcp-app.html"
set "PET_URL=file:///%PET_HTML:\=/%"

where msedge >nul 2>&1
if %errorlevel%==0 (
  start "" msedge --app="%PET_URL%" --window-size=440,470
  exit /b 0
)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="%PET_URL%" --window-size=440,470
  exit /b 0
)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app="%PET_URL%" --window-size=440,470
  exit /b 0
)
start "" "%PET_HTML%"
