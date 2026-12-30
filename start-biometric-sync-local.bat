@echo off
title MOB HR - Moon Vine Local Biometric Sync (192.168.1.138)
echo ========================================================
echo   MOB HR - MOON VINE Local Biometric Sync
echo   Connected to Machine: 192.168.1.138
echo   Forwarding to: http://localhost:3000
echo ========================================================
echo.
npx tsx scripts/hikvision-sync.ts --local --watch
pause
