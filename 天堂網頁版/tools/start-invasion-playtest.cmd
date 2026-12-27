@echo off
chcp 65001 >nul
cd /d "%~dp0.."
node data/server/invasion-playtest.cjs
pause
