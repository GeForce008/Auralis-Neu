@echo off
chcp 65001 >nul
title Auralis Neu - Editor
echo Editor startet... Browser oeffnet gleich.
echo Dieses Fenster offen lassen, zum Beenden schliessen.
start "" http://localhost:8734/editor.html
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
