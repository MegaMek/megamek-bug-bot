# Copyright (C) 2026 The MegaMek Team. All Rights Reserved.
#
# This file is part of MegaMek Bug Bot, licensed under the GNU General Public License (GPL), version 3 or
# (at your option) any later version. See LICENSE and LICENSE.code.
#
# Registers the "MegaMek Bug Bot" task in Windows Task Scheduler for the folder this script sits in, then starts it.
# The task runs scripts\run-bot.cmd in a hidden window when you log in. Run it again after moving the folder.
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

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Output 'Node is not installed. Install Node 20 or newer from https://nodejs.org and run this again.'
    exit 1
}
if (-not (Test-Path (Join-Path $botFolder '.env'))) {
    Write-Output "No .env in $botFolder. Copy it from the other PC (or .env.example and fill it in) first."
    exit 1
}
if (-not (Test-Path (Join-Path $botFolder 'node_modules'))) {
    Write-Output 'Installing packages...'
    Push-Location $botFolder
    npm install --omit=dev
    Pop-Location
}

Stop-Bot
$runScript = Join-Path $PSScriptRoot 'run-bot.cmd'
$user = "$env:USERDOMAIN\$env:USERNAME"
$action = New-ScheduledTaskAction -Execute "$PSHOME\powershell.exe" `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"& '$runScript'`"" `
    -WorkingDirectory $botFolder
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 5)
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Force -Action $action -Trigger $trigger -Settings $settings `
    -Principal $principal -Description "Runs the MegaMek Discord bug bot ($botFolder) and restarts it if it stops." |
    Out-Null
Start-ScheduledTask -TaskName $taskName

$log = Join-Path $botFolder ("logs\bot-{0}.log" -f (Get-Date -Format yyyy-MM-dd))
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    if ((Test-Path $log) -and (Select-String -Path $log -Pattern 'Logged in as' -Quiet)) { break }
}
Write-Output "Installed the $taskName task. Last lines of $log :"
if (Test-Path $log) { Get-Content $log -Tail 3 }
