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

// What became of every report, kept after its draft is gone: one JSON line per event in history.jsonl.

import { mkdirSync } from 'node:fs';
import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';

/** Discord closes a form after 15 minutes, so a report started longer ago than this will not arrive. */
const FORM_MINUTES = 15;

export class History {
    constructor(directory) {
        this.file = path.resolve(directory, 'history.jsonl');
        mkdirSync(path.dirname(this.file), { recursive: true });
    }

    /**
     * Never throws: a full disk must not stop a report.
     * @param {'opened' | 'refused' | 'failed' | 'sent' | 'filed' | 'rejected'} type
     * @param {object} details who and whoId for a player's own step; id, the draft's, from "sent" on
     */
    async record(type, details) {
        try {
            await appendFile(this.file, `${JSON.stringify({ at: new Date().toISOString(), type, ...details })}\n`);
        } catch (error) {
            console.error(`${new Date().toISOString()} could not write the history: ${error.message}`);
        }
    }

    async events() {
        let text = '';
        try {
            text = await readFile(this.file, 'utf8');
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        }
        const events = [];
        for (const line of text.split('\n').filter(Boolean)) {
            try {
                events.push(JSON.parse(line));
            } catch {
                // A line cut short by a crash.
            }
        }
        return events;
    }
}

/**
 * One entry per attempt, newest first.
 * @param {object[]} events from History.events, oldest first
 * @param {object[]} waiting from DraftStore.list
 * @returns {{id: string | null, at: string, who: string, what: string, title: string | null, repository: string | null,
 *     status: 'waiting' | 'filed' | 'rejected' | 'refused' | 'failed' | 'filling in' | 'never finished',
 *     by: string | null, via: string | null, closedAt: string | null, url: string | null, reason: string | null}[]}
 */
export function attempts(events, waiting, now = Date.now()) {
    const entries = [];
    const byId = new Map();
    const open = new Map();
    const add = (event, status) => {
        const entry = { id: event.id ?? null, at: event.at, who: event.who ?? '', what: event.what ?? '',
            title: event.title ?? null, repository: event.repository ?? null, status, by: null, via: null,
            closedAt: null, url: null, reason: event.reason ?? null };
        entries.push(entry);
        return entry;
    };

    for (const event of events) {
        if (event.type === 'opened') {
            // Picking the program is the next step of the same attempt.
            const started = open.get(event.whoId);
            if (started && Date.parse(event.at) - Date.parse(started.at) < FORM_MINUTES * 60_000) {
                started.what = event.what;
            } else {
                open.set(event.whoId, add(event, 'never finished'));
            }
        } else if (['sent', 'refused', 'failed'].includes(event.type)) {
            const started = open.get(event.whoId);
            if (started) {
                entries.splice(entries.indexOf(started), 1);
                open.delete(event.whoId);
            }
            const entry = add(event, event.type === 'sent' ? 'waiting' : event.type);
            if (event.id) {
                byId.set(event.id, entry);
            }
        } else if (byId.has(event.id)) {
            Object.assign(byId.get(event.id), { status: event.type, by: event.by, via: event.via, closedAt: event.at,
                url: event.url ?? null, reason: event.reason ?? null });
            byId.get(event.id).repository = event.repository ?? byId.get(event.id).repository;
        }
    }
    for (const entry of open.values()) {
        if (now - Date.parse(entry.at) < FORM_MINUTES * 60_000) {
            entry.status = 'filling in';
        }
    }
    // The drafts are what can be approved, whatever the history says.
    for (const draft of waiting) {
        const entry = byId.get(draft.id) ?? add({ id: draft.id, at: draft.createdAt, who: draft.reporterName,
            what: draft.kind }, 'waiting');
        Object.assign(entry, { status: 'waiting', title: draft.title, repository: draft.repository });
    }
    return entries.sort((a, b) => b.at.localeCompare(a.at));
}
