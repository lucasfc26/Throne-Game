@echo off
chcp 65001 >nul
title THRONE - servidor
cd /d "%~dp0"
node tools\host.mjs %*
pause
