@echo off
node "%~dp0serve.mjs" --wsl --open
if errorlevel 1 pause
