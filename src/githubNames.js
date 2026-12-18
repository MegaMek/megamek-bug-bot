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
