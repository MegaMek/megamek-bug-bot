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

// Approving and rejecting, the same whether the team member is on Discord or at the dashboard.

import { REPOSITORIES, issueForDraft } from './issueBody.js';

export class Review {
    /**
     * @param {object} parts
     * @param {(draft: object, message: string) => Promise<void>} parts.tellReporter
     */
    constructor({ config, drafts, github, history, tellReporter }) {
        Object.assign(this, { config, drafts, github, history, tellReporter });
        /** Reports being dealt with right now, so that two people cannot both file one. */
        this.busy = new Set();
    }

    /**
     * @param {string} id the draft's
     * @param {string} by who approved it
     * @param {'discord' | 'dashboard'} via
     * @param {(draft: object, outcome: {content: string, issue?: object}) => Promise<void>} showOutcome updates the
     *     team's post; issue is given on a dry run only
     * @returns {Promise<{ok: boolean, message: string, url?: string}>}
     */
    approve(id, by, via, showOutcome) {
        return this.#once(id, async ({ draft, fileData }) => {
            if (this.config.dryRun) {
                const issue = issueForDraft(draft, fileData.map(() => 'https://example.invalid/dry-run'), by);
                await this.drafts.remove(id);
                const message = `**Dry run.** Approved by ${by}. This would be filed to `
                    + `${this.github.ownerOf(draft.repository)}/${draft.repository} as "${issue.title}"; the body is `
                    + 'attached.';
                await this.#show(showOutcome, draft, { content: message, issue });
                return { ok: true, message };
            }

            // Kept with the draft, because GitHub refuses the same file name again if a first try failed halfway.
            const fileUrls = draft.fileUrls ?? [];
            for (const [index, file] of (draft.attachments ?? []).entries()) {
                if (!fileUrls[index]) {
                    fileUrls.push(await this.github.storeAttachment(
                        `${draft.id}-${index + 1}-${safeFileName(file.name)}`, fileData[index]));
                    await this.drafts.save({ ...draft, fileUrls });
                }
            }
            const isRfe = draft.kind === 'rfe';
            const tracker = REPOSITORIES[draft.repository];
            const filed = await this.github.createIssue(draft.repository, issueForDraft(draft, fileUrls, by), isRfe,
                (isRfe ? tracker.rfeLabels : tracker.bugLabels) !== false);
            // It is on GitHub now. The draft goes at once, so that a failure below cannot get it filed again.
            await this.drafts.remove(id);
            await this.history.record('filed', { id, by, via, url: filed.url, repository: draft.repository,
                kind: draft.kind, reporterId: draft.reporterId });

            const message = `Filed as ${filed.url} by ${by}.`;
            await this.#show(showOutcome, draft, { content: message });
            await this.tellReporter(draft, `the MegaMek team accepted your ${reportNoun(draft)} "${draft.title}". It's `
                + `filed as ${filed.url}`);
            return { ok: true, message, url: filed.url };
        });
    }

    /** As approve; the reason is posted for the player. */
    reject(id, reason, by, via, showOutcome) {
        return this.#once(id, async ({ draft }) => {
            await this.drafts.remove(id);
            await this.history.record('rejected', { id, by, via, reason, repository: draft.repository });
            const message = `Rejected by ${by}: ${reason}`;
            await this.#show(showOutcome, draft, { content: message });
            await this.tellReporter(draft, `the MegaMek team checked your ${reportNoun(draft)} "${draft.title}" and `
                + `didn't file it: ${reason}`);
            return { ok: true, message };
        });
    }

    async #once(id, handle) {
        if (this.busy.has(id)) {
            return { ok: false, message: 'Someone else is dealing with that report right now.' };
        }
        this.busy.add(id);
        try {
            const loaded = await this.drafts.load(id);
            return loaded ? await handle(loaded)
                : { ok: false, message: 'That draft is gone; was it dealt with already?' };
        } finally {
            this.busy.delete(id);
        }
    }

    /** The report is dealt with by now, so a post that cannot be updated is only logged. */
    async #show(showOutcome, draft, outcome) {
        try {
            await showOutcome(draft, outcome);
        } catch (error) {
            console.warn(`Could not update the team's post for ${draft.id}: ${error.message}`);
        }
    }
}

function reportNoun(draft) {
    return draft.kind === 'rfe' ? 'enhancement request' : 'bug report';
}

function safeFileName(name) {
    return name.replace(/[^A-Za-z0-9._-]+/g, '_');
}
