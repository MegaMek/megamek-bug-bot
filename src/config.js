/*
 * Copyright (C) 2026 The MegaMek Team. All Rights Reserved.
 *
 * This file is part of MegaMek Bug Bot.
 *
 * MegaMek Bug Bot is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License (GPL),
 * version 3 or (at your option) any later version,
 * as published by the Free Software Foundation.
 *
 * MegaMek Bug Bot is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty
 * of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License for more details.
 *
 * A copy of the GPL should have been included with this project;
 * if not, see <https://www.gnu.org/licenses/>.
 *
 * NOTICE: The MegaMek organization is a non-profit group of volunteers
 * creating free software for the BattleTech community.
 *
 * MechWarrior, BattleMech, `Mech and AeroTech are registered trademarks
 * of The Topps Company, Inc. All Rights Reserved.
 *
 * Catalyst Game Labs and the Catalyst Game Labs logo are trademarks of
 * InMediaRes Productions, LLC.
 *
 * MechWarrior Copyright Microsoft Corporation. MegaMek was created under
 * Microsoft's "Game Content Usage Rules"
 * <https://www.xbox.com/en-US/developers/rules> and it is not endorsed by or
 * affiliated with Microsoft.
 */

// Settings come from the environment (.env when started with npm start). See .env.example.

function required(name) {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing setting ${name}; see .env.example`);
    }
    return value;
}

function optional(name, fallback) {
    const value = process.env[name];
    return (value === undefined || value === '') ? fallback : value;
}

function commandVisibility(value) {
    const visibility = value.trim().toLowerCase();
    if (!['administrators', 'moderators', 'everyone'].includes(visibility)) {
        throw new Error(`COMMAND_VISIBLE_TO must be administrators, moderators or everyone, not "${value}"`);
    }
    return visibility;
}

function reminderTime(value) {
    if (value.trim() === '' || value.trim().toLowerCase() === 'off') {
        return null;
    }
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
        throw new Error(`REMINDER_TIME must look like 18:00, or be empty to turn it off, not "${value}"`);
    }
    return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function loadConfig() {
    const dryRun = optional('DRY_RUN', 'true').toLowerCase() !== 'false';
    return {
        discordToken: required('DISCORD_TOKEN'),
        discordApplicationId: required('DISCORD_APPLICATION_ID'),
        discordGuildId: required('DISCORD_GUILD_ID'),
        staffChannelId: required('STAFF_CHANNEL_ID'),
        // Roles whose members may pick the repository, approve and reject, comma separated (Developer, Engineer,
        // Administrator).
        // STAFF_ROLE_ID is the older single-role name for the same thing. With neither set, nobody can approve.
        teamRoleIds: optional('TEAM_ROLE_IDS', optional('STAFF_ROLE_ID', ''))
            .split(',').map((id) => id.trim()).filter(Boolean),
        // Channels /bug works in, comma separated. Empty means every channel.
        allowedChannelIds: optional('ALLOWED_CHANNEL_IDS', '').split(',').map((id) => id.trim()).filter(Boolean),
        // Who sees /bug: administrators (the default, for testing on a live server), moderators (Manage Messages)
        // or everyone. Run npm run register again after changing it.
        commandVisibleTo: commandVisibility(optional('COMMAND_VISIBLE_TO', 'administrators')),

        // A daily reminder in the review channel while reports are waiting: the local time to post it (HH:MM, the
        // computer's clock; empty turns it off) and the roles to ping (Developer by default; a role must be set as
        // mentionable in Server Settings for the ping to notify).
        reminderTime: reminderTime(optional('REMINDER_TIME', '11:00')),
        reminderRoleIds: optional('REMINDER_ROLE_IDS', '458707459985506304')
            .split(',').map((id) => id.trim()).filter(Boolean),

        // DRY_RUN=true (the default) never writes to GitHub: approving posts the finished issue as a file instead.
        dryRun,
        githubToken: dryRun ? optional('GITHUB_TOKEN', '') : required('GITHUB_TOKEN'),
        // Point this at your own account to rehearse against forks of megamek, megameklab and mekhq.
        githubOwner: optional('GITHUB_OWNER', 'MegaMek'),
        issueLabels: optional('ISSUE_LABELS', 'Bug').split(',').map((label) => label.trim()).filter(Boolean),
        issueType: optional('ISSUE_TYPE', 'Bug'),
        // Enhancement requests (/rfe) file as the suite's RFE form does.
        rfeLabels: optional('RFE_LABELS', '(RFE) Enhancement').split(',').map((label) => label.trim()).filter(Boolean),
        rfeType: optional('RFE_TYPE', 'Feature'),

        // Where attached zips are kept, since GitHub's API cannot attach files to an issue: release assets in
        // this repository, one release per month.
        attachmentsRepository: optional('ATTACHMENTS_REPOSITORY', ''),
        // Must be public, or anyone reading a filed issue gets a 404 on its files. GITHUB_OWNER when left out.
        attachmentsOwner: optional('ATTACHMENTS_OWNER', ''),
        // Trackers filed under another owner than GITHUB_OWNER, as "repository=owner" pairs: "mekbay=MegaMek".
        repositoryOwners: Object.fromEntries(optional('REPOSITORY_OWNERS', '').split(',')
            .map((pair) => pair.split('=').map((part) => part.trim())).filter(([name, owner]) => name && owner)),

        maxAttachmentBytes: Number(optional('MAX_ATTACHMENT_MB', '25')) * 1024 * 1024,
        dataDirectory: optional('DATA_DIRECTORY', 'data'),
    };
}
