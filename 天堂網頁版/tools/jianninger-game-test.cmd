@echo off
cd /d "%~dp0\.."
start "JianNingEr game test" /min node tools\jianninger-game-test.cjs
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8767/"
