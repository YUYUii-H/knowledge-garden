@echo off
chcp 65001 >nul
"%~dp0.pyenv\Scripts\python.exe" "%~dp0launcher.py"
if errorlevel 1 pause
