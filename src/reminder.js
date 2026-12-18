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
