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

// Reports waiting for the team. Kept on disk, files included, because Discord's attachment links expire and the
// bot may restart before someone gets round to approving.

import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class DraftStore {
    constructor(directory) {
        this.directory = path.resolve(directory, 'drafts');
    }

    /**
     * @param {object} draft the report; its attachments list names the files, in the same order as fileData
     * @param {Buffer[] | null} [fileData] the files' contents, on the first save only; later saves keep them
     */
    async save(draft, fileData = null) {
        const id = draft.id ?? randomUUID().slice(0, 8);
        const folder = path.join(this.directory, id);
        await mkdir(folder, { recursive: true });
        for (const [index, data] of (fileData ?? []).entries()) {
            await writeFile(path.join(folder, `file-${index}`), data);
        }
        const stored = { ...draft, id };
        await writeFile(path.join(folder, 'draft.json'), JSON.stringify(stored, null, 2));
        return stored;
    }

    /** @returns {Promise<null | {draft: object, fileData: Buffer[]}>} */
    async load(id) {
        // Ids come back from Discord button ids, which players cannot forge, but never trust a path piece anyway.
        if (!/^[0-9a-f]{8}$/.test(id)) {
            return null;
        }
        const folder = path.join(this.directory, id);
        try {
            const draft = JSON.parse(await readFile(path.join(folder, 'draft.json'), 'utf8'));
            const fileData = [];
            for (let index = 0; index < (draft.attachments ?? []).length; index++) {
                fileData.push(await readFile(path.join(folder, `file-${index}`)));
            }
            return { draft, fileData };
        } catch (error) {
            if (error.code === 'ENOENT') {
                return null;
            }
            throw error;
        }
    }

    /** Every report still waiting, oldest first, without their files. Each has createdAt (ISO time). */
    async list() {
        const ids = await readdir(this.directory).catch(() => []);
        const waiting = [];
        for (const id of ids.filter((name) => /^[0-9a-f]{8}$/.test(name))) {
            const file = path.join(this.directory, id, 'draft.json');
            try {
                const draft = JSON.parse(await readFile(file, 'utf8'));
                // Reports from before createdAt was kept fall back to when their draft was last saved.
                draft.createdAt ??= (await stat(file)).mtime.toISOString();
                waiting.push(draft);
            } catch {
                // A half-written or removed draft: skip it.
            }
        }
        return waiting.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    async remove(id) {
        if (/^[0-9a-f]{8}$/.test(id)) {
            await rm(path.join(this.directory, id), { recursive: true, force: true });
        }
    }
}
