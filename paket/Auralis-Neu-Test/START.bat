@echo off
chcp 65001 >nul
title Auralis Neu - Test
echo Auralis Neu startet... Browser oeffnet gleich.
echo Dieses Fenster offen lassen, zum Beenden schliessen.
start "" http://localhost:8734/index.html
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
