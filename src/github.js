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

import { Octokit } from '@octokit/rest';

/** Words common to almost every bug title, which would match unrelated issues in the duplicate search. */
const FILLER_WORDS = new Set(['bug', 'bugs', 'test', 'tests', 'testing', 'issue', 'issues', 'error', 'errors',
    'problem', 'problems', 'broken', 'wrong', 'when', 'with', 'from', 'that', 'this', 'there', 'have', 'after',
    'before', 'does', 'doesn', 'will', 'into', 'they', 'then', 'than', 'them', 'were', 'what', 'work', 'works',
    'working', 'should', 'would', 'could', 'still', 'being', 'some', 'only', 'also', 'just', 'even']);

/**
 * Everything the bot does on GitHub. With no token (a dry run), searches still work, unauthenticated and rate
 * limited, and nothing is ever written.
 */
export class GitHub {
    constructor(config) {
        this.config = config;
        this.octokit = new Octokit({
            auth: config.githubToken || undefined,
            userAgent: 'megamek-bug-bot',
        });
    }

    /**
     * Open or closed issues whose titles share words with this one, so staff can spot a duplicate before approving.
     *
     * @returns {Promise<{number: number, title: string, url: string, state: string}[]>}
     */
    /** The account a tracker lives under: GITHUB_OWNER unless REPOSITORY_OWNERS names another. */
    ownerOf(repository) {
        return this.config.repositoryOwners?.[repository] ?? this.config.githubOwner;
    }

    async findSimilarIssues(repository, title) {
        const words = (title.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((word) => !FILLER_WORDS.has(word));
        if (words.length === 0) {
            return [];
        }
        // Any of the title's words, ranked by GitHub's best match; requiring all of them misses reworded duplicates.
        const anyWord = [...new Set(words)].slice(0, 6).join(' OR ');
        const query = `repo:${this.ownerOf(repository)}/${repository} is:issue in:title (${anyWord})`;
        try {
            const { data } = await this.octokit.request('GET /search/issues', {
                q: query, per_page: 5, advanced_search: 'true',
            });
            return data.items.map((item) => ({
                number: item.number, title: item.title, url: item.html_url, state: item.state,
            }));
        } catch (error) {
            console.warn(`Duplicate search failed: ${error.message}`);
            return [];
        }
    }

    /**
     * Stores an attached file as a release asset, since the issues API cannot take attachments.
     *
     * @returns {Promise<string>} the file's download link
     */
    async storeAttachment(fileName, data) {
        const repositoryName = this.config.attachmentsRepository;
        if (!repositoryName) {
            throw new Error('ATTACHMENTS_REPOSITORY is not set');
        }
        const owner = this.config.attachmentsOwner || this.config.githubOwner;
        const release = await this.monthlyRelease(owner, repositoryName);
        const { data: asset } = await this.octokit.request({
            method: 'POST',
            url: release.upload_url,
            name: fileName,
            data,
            headers: { 'content-type': 'application/octet-stream', 'content-length': data.length },
        });
        return asset.browser_download_url;
    }

    /** One release per month keeps each well under GitHub's per-release asset limit. */
    async monthlyRelease(owner, repo) {
        const tag = `bug-reports-${new Date().toISOString().slice(0, 7)}`;
        try {
            const { data } = await this.octokit.rest.repos.getReleaseByTag({ owner, repo, tag });
            return data;
        } catch (error) {
            if (error.status !== 404) {
                throw error;
            }
            const { data } = await this.octokit.rest.repos.createRelease({
                owner, repo, tag_name: tag, name: `Bug report files ${tag.slice(-7)}`,
                body: 'Files players attached to bug reports filed from the MegaMek Discord.',
            });
            return data;
        }
    }

    /** Whether a GitHub account by this name exists, so a mistyped name never ends up mentioning a stranger. */
    async userExists(username) {
        try {
            const { data } = await this.octokit.users.getByUsername({ username });
            return data.type === 'User';
        } catch (error) {
            if (error.status === 404) {
                return false;
            }
            throw error;
        }
    }

    /**
     * @param {string} repository
     * @param {{title: string, body: string}} issue
     * @param {boolean} [isEnhancement] an enhancement request, filed with the RFE labels and type
     * @param {boolean} [useLabels] false for a tracker that uses no labels; the issue type is still set
     * @returns {Promise<{number: number, url: string}>}
     */
    async createIssue(repository, { title, body }, isEnhancement = false, useLabels = true) {
        const labels = !useLabels ? [] : isEnhancement ? this.config.rfeLabels : this.config.issueLabels;
        const type = isEnhancement ? this.config.rfeType : this.config.issueType;
        const parameters = { owner: this.ownerOf(repository), repo: repository, title, body, labels };
        try {
            const { data } = await this.octokit.rest.issues.create({ ...parameters, type });
            return { number: data.number, url: data.html_url };
        } catch (error) {
            // A repository without that issue type, or a token that may not set types, rejects the whole call.
            if (error.status !== 422 || !type) {
                throw error;
            }
            console.warn(`Creating with issue type "${type}" failed (${error.message}); retrying without`);
            const { data } = await this.octokit.rest.issues.create(parameters);
            return { number: data.number, url: data.html_url };
        }
    }
}
