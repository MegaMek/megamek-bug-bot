# Copyright (C) 2026 The MegaMek Team. All Rights Reserved.
#
# This file is part of MegaMek Bug Bot, licensed under the GNU General Public License (GPL), version 3 or
# (at your option) any later version. See LICENSE and LICENSE.code.
#
# Registers the "MegaMek Bug Bot" task in Windows Task Scheduler for the folder this script sits in, then starts it.
# The task runs scripts\run-bot.cmd at boot, at log-on and every 15 minutes, whether or not anyone is signed in. Run it
# again, from an admin PowerShell, after moving the folder.
#
#   powershell -ExecutionPolicy Bypass -File scripts\install-task.ps1             install and start
#   powershell -ExecutionPolicy Bypass -File scripts\install-task.ps1 -Uninstall  stop and remove

param([switch]$Uninstall)

$taskName = 'MegaMek Bug Bot'
$botFolder = Split-Path -Parent $PSScriptRoot

function Stop-Bot {
    if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
        Stop-ScheduledTask -TaskName $taskName
    }
    # Ending the task leaves the restart loop's node.exe running; stop it so the token is free.
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object { $_.CommandLine -like '*src\bot.js*' -or $_.CommandLine -like '*src/bot.js*' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
    Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" |
        Where-Object { $_.CommandLine -like '*run-bot.cmd*' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
}

if ($Uninstall) {
    Stop-Bot
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Output "Removed the $taskName task and stopped the bot."
    return
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Output 'Run this from an admin PowerShell (right-click PowerShell > Run as administrator): a task that starts at boot needs it.'
    exit 1
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Output 'Node is not installed. Install Node 20 or newer from https://nodejs.org and run this again.'
    exit 1
}
if (-not (Test-Path (Join-Path $botFolder '.env'))) {
    Write-Output "No .env in $botFolder. Copy it from the other PC (or .env.example and fill it in) first."
    exit 1
}
Stop-Bot

# Every run installs exactly what package-lock.json lists, so "git pull" then this script is a whole update. npm.cmd,
# not npm: PowerShell's default policy blocks npm.ps1. "ci" never rewrites the lock file, so the next pull is clean.
Write-Output 'Installing packages...'
Push-Location $botFolder
npm.cmd ci --omit=dev --no-fund
$npmResult = $LASTEXITCODE
Pop-Location
if ($npmResult -ne 0) {
    Write-Output 'npm could not install the packages; the bot was not started.'
    exit 1
}

# Only a log-in after this start counts: the day's log already holds earlier ones.
$log = Join-Path $botFolder ("logs\bot-{0}.log" -f (Get-Date -Format yyyy-MM-dd))
$linesBefore = 0
if (Test-Path $log) { $linesBefore = @(Get-Content $log).Count }
$runScript = Join-Path $PSScriptRoot 'run-bot.cmd'
$user = "$env:USERDOMAIN\$env:USERNAME"
$action = New-ScheduledTaskAction -Execute "$PSHOME\powershell.exe" `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"& '$runScript'`"" `
    -WorkingDirectory $botFolder
# At boot, so a Windows Update restart brings it back with nobody signed in; at log-on as before; and every 15
# minutes, which starts it again if it was ended. run-bot.cmd quits at once when a bot is already running.
$triggers = @(
    (New-ScheduledTaskTrigger -AtStartup),
    (New-ScheduledTaskTrigger -AtLogOn -User $user),
    (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 15))
)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 5)
# S4U is "run whether the user is logged on or not" without storing a password. The bot only needs the internet and
# its own folder, which S4U allows.
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType S4U -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Force -Action $action -Trigger $triggers -Settings $settings `
    -Principal $principal -Description "Runs the MegaMek Discord bug bot ($botFolder) and restarts it if it stops." |
    Out-Null
Start-ScheduledTask -TaskName $taskName

$loggedIn = $false
for ($i = 0; $i -lt 30 -and -not $loggedIn; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path $log) {
        $loggedIn = [bool](Get-Content $log | Select-Object -Skip $linesBefore | Select-String -Pattern 'Logged in as' -Quiet)
    }
}
if ($loggedIn) {
    Write-Output "The bot is running. New lines in $log :"
} else {
    Write-Output "The bot has not logged in after 30 seconds. Check $log :"
}
if (Test-Path $log) { Get-Content $log | Select-Object -Skip $linesBefore }
