@echo off
rem Copyright (C) 2026 The MegaMek Team. All Rights Reserved.
rem
rem This file is part of MegaMek Bug Bot, licensed under the GNU General Public License (GPL), version 3 or
rem (at your option) any later version. See LICENSE and LICENSE.code.
rem
rem Runs the bot and starts it again whenever it stops, logging to logs\bot-YYYY-MM-DD.log. Windows Task Scheduler
rem starts this at boot, at log-on and every 15 minutes (see README, "Running it on Windows").
rem
rem The pause between restarts is 2 minutes on purpose: Discord allows 1,000 log-ins a day, and a bot that keeps
rem failing to log in faster than that can have its token reset by Discord.

cd /d "%~dp0.."
if not exist logs mkdir logs

rem The task also starts this at boot and every 15 minutes, and Windows can lose track of a loop it started, so a
rem bot that is already running means this copy quits: two bots on one token answer every button twice.
powershell -NoProfile -Command "if (Get-CimInstance Win32_Process -Filter 'Name=''node.exe''' | Where-Object { $_.CommandLine -match 'src.bot\.js' }) { exit 1 }"
if errorlevel 1 exit /b 0

:loop
for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set TODAY=%%d
set LOG=logs\bot-%TODAY%.log
echo %DATE% %TIME% starting the bot>> "%LOG%"
node --env-file=.env src\bot.js >> "%LOG%" 2>&1
echo %DATE% %TIME% the bot stopped with code %ERRORLEVEL%; starting it again in 2 minutes>> "%LOG%"
timeout /t 120 /nobreak > nul
goto loop
