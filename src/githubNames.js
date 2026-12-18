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

// Players' GitHub usernames, remembered by Discord id so they give it once. Optional: a player who gives one is
// @mentioned in the filed issue, which subscribes them to it on GitHub.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** GitHub's own rule: 1 to 39 letters, digits or single hyphens, not starting or ending with a hyphen. */
export const GITHUB_USERNAME = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export class GitHubNames {
    constructor(directory) {
        this.file = path.resolve(directory, 'github-names.json');
    }

    async #all() {
        try {
            return JSON.parse(await readFile(this.file, 'utf8'));
        } catch (error) {
            if (error.code === 'ENOENT') {
                return {};
            }
            throw error;
        }
    }

    /** @returns {Promise<string | null>} */
    async get(discordId) {
        return (await this.#all())[discordId] ?? null;
    }

    /** Remembers a username, or forgets it when given null. */
    async set(discordId, username) {
        const names = await this.#all();
        if (username) {
            names[discordId] = username;
        } else {
            delete names[discordId];
        }
        await mkdir(path.dirname(this.file), { recursive: true });
        await writeFile(this.file, JSON.stringify(names, null, 2));
    }
}
