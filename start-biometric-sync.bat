@echo off
title MOB HR - Moon Vine Biometric Sync (192.168.1.138)
echo ========================================================
echo   MOB HR - MOON VINE Hikvision Biometric Sync
echo   Connected to Machine: 192.168.1.138
echo   Forwarding to: https://mob-hr-system.vercel.app
echo ========================================================
echo.
npx tsx scripts/hikvision-sync.ts --watch
pause
