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

// The text of the team's daily reminder, kept apart from bot.js so it can be tested without Discord.

import { REPOSITORIES } from './issueBody.js';

const MAX_LISTED = 15;

/**
 * @param {object[]} waiting the waiting drafts, oldest first, each with title, repository, createdAt and
 *        maybe reviewMessageId
 * @param {{guildId: string, channelId: string, roleIds: string[]}} where
 * @param {Date} [now]
 * @returns {string | null} null when nothing is waiting
 */
export function reminderText(waiting, { guildId, channelId, roleIds }, now = new Date()) {
    if (waiting.length === 0) {
        return null;
    }
    const lines = waiting.slice(0, MAX_LISTED).map((draft) => {
        const title = short(draft.title, 80).replace(/[[\]]/g, '');
        const link = draft.reviewMessageId
            ? `[${title}](https://discord.com/channels/${guildId}/${channelId}/${draft.reviewMessageId})`
            : title;
        return `• ${link} (${REPOSITORIES[draft.repository]?.display ?? draft.repository}, `
            + `${waitingFor(draft.createdAt, now)})`;
    });
    if (waiting.length > MAX_LISTED) {
        lines.push(`…and ${waiting.length - MAX_LISTED} more.`);
    }
    const pings = roleIds.map((id) => `<@&${id}>`).join(' ');
    const count = waiting.length === 1 ? '1 report is' : `${waiting.length} reports are`;
    return `${pings} ${count} waiting for a check:\n${lines.join('\n')}`.trim();
}

function waitingFor(createdAt, now) {
    const hours = Math.floor((now - new Date(createdAt)) / (60 * 60 * 1000));
    if (hours < 1) {
        return 'just in';
    }
    if (hours < 48) {
        return `waiting ${hours} h`;
    }
    return `waiting ${Math.floor(hours / 24)} days`;
}

function short(value, length) {
    const text = (value ?? '').trim() || '-';
    return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}
