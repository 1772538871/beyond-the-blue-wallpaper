@echo off
chcp 65001>nul
title 海上列车 本地预览
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 没找到 Node.js，无法启动本地预览。请把这段文字发给我。
  pause
  exit /b 1
)
node serve.cjs
pause
