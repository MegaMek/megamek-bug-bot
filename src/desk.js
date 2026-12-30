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

// How the dashboard approves and rejects. Only the running bot may do either, since it holds the Discord connection and
// must not file a report twice. So scripts/reports.js leaves a request file, and the bot does it and leaves the answer.
// Anyone who can write to the data folder can approve, which on the droplet is the bot's own user and root.

import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** A request the bot finds later than this was given up on, and must not surprise anyone. */
const FRESH_MS = 30_000;
const ANSWER_MS = 90_000;
const REQUEST = /^[0-9a-f-]{36}\.request$/;

export const MAX_REASON = 1000;

/** @returns {string | null} what is wrong with a request, or null */
export function requestProblem({ action, id, by, reason }) {
    if (!['approve', 'reject'].includes(action)) {
        return 'The action must be approve or reject.';
    }
    if (!/^[0-9a-f]{8}$/.test(id ?? '')) {
        return 'That is not a report id.';
    }
    // The name goes into the GitHub issue and the team's post.
    if (!/^[\p{L}\p{N}_.][\p{L}\p{N}_. -]{0,39}$/u.test(by ?? '')) {
        return 'Say who is doing it, in up to 40 letters and digits.';
    }
    if (action === 'reject' && (typeof reason !== 'string' || !reason.trim() || reason.length > MAX_REASON)) {
        return `Rejecting needs a reason, up to ${MAX_REASON} characters.`;
    }
    return null;
}

/** The bot's side. */
export class Desk {
    /** @param {(request: object) => Promise<{ok: boolean, message: string}>} handle */
    constructor(directory, handle) {
        this.directory = path.resolve(directory, 'desk');
        this.handle = handle;
        this.isChecking = false;
    }

    async start() {
        // Whatever is left from before a restart has nobody waiting for it.
        await rm(this.directory, { recursive: true, force: true });
        await mkdir(this.directory, { recursive: true });
        setInterval(() => this.check(), 1000).unref();
    }

    async check() {
        if (this.isChecking) {
            return;
        }
        this.isChecking = true;
        try {
            for (const name of (await readdir(this.directory)).filter((file) => REQUEST.test(file))) {
                await this.#answer(path.join(this.directory, name.replace('.request', '')));
            }
        } catch (error) {
            console.error(`${new Date().toISOString()} dashboard requests: ${error.message}`);
        } finally {
            this.isChecking = false;
        }
    }

    async #answer(base) {
        try {
            await rename(`${base}.request`, `${base}.working`);
        } catch {
            // Withdrawn a moment ago.
            return;
        }
        let answer;
        try {
            const request = JSON.parse(await readFile(`${base}.working`, 'utf8'));
            const problem = Date.now() - request.at > FRESH_MS ? 'That request was too old.' : requestProblem(request);
            if (!problem) {
                console.log(`${new Date().toISOString()} ${request.action} ${request.id} from ${request.by} at the `
                    + 'dashboard');
            }
            answer = problem ? { ok: false, message: problem } : await this.handle(request);
        } catch (error) {
            console.error(error);
            answer = { ok: false, message: `It failed: ${error.message}` };
        }
        await writeFile(`${base}.part`, JSON.stringify(answer));
        await rename(`${base}.part`, `${base}.answer`);
        await rm(`${base}.working`, { force: true });
        setTimeout(() => rm(`${base}.answer`, { force: true }).catch(() => {}), ANSWER_MS * 2).unref();
    }
}

/** The dashboard's side: leaves a request and waits for the bot's answer. */
export async function ask(directory, request, { pickUpMs = 10_000, answerMs = ANSWER_MS } = {}) {
    const problem = requestProblem(request);
    if (problem) {
        return { ok: false, message: problem };
    }
    const base = path.resolve(directory, 'desk', randomUUID());
    try {
        await writeFile(`${base}.part`, JSON.stringify({ ...request, at: Date.now() }));
        await rename(`${base}.part`, `${base}.request`);
    } catch (error) {
        if (error.code === 'ENOENT') {
            return { ok: false, message: "The bug bot isn't running. Nothing was done." };
        }
        throw error;
    }

    const started = Date.now();
    let isWithdrawable = true;
    while (Date.now() - started < answerMs) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        try {
            const answer = JSON.parse(await readFile(`${base}.answer`, 'utf8'));
            await rm(`${base}.answer`, { force: true });
            return answer;
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        }
        if (isWithdrawable && Date.now() - started > pickUpMs) {
            isWithdrawable = false;
            try {
                await rm(`${base}.request`);
                return { ok: false, message: "The bug bot isn't answering. Nothing was done." };
            } catch {
                // The bot has it, so wait for the answer.
            }
        }
    }
    return { ok: false, message: 'The bot is still working on it. Refresh in a minute to see what happened.' };
}
