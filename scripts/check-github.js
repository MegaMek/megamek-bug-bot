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

// Checks the GitHub token can reach every repository the bot writes to, without writing anything:
//   node --env-file=.env scripts/check-github.js

import { Octokit } from '@octokit/rest';

const owner = process.env.GITHUB_OWNER || 'MegaMek';
const attachments = process.env.ATTACHMENTS_REPOSITORY;
const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN, userAgent: 'megamek-bug-bot' });

const { data: user } = await octokit.rest.users.getAuthenticated();
console.log(`Token belongs to ${user.login}`);

for (const repo of ['megamek', 'megameklab', 'mekhq', 'mm-data', 'mekbay', attachments].filter(Boolean)) {
    try {
        const { data } = await octokit.rest.repos.get({ owner, repo });
        const issues = data.has_issues ? 'issues on' : 'ISSUES OFF';
        const push = data.permissions?.push ? 'can write' : 'READ ONLY';
        console.log(`${owner}/${repo}: ${data.private ? 'private' : 'public'}, ${issues}, ${push}`);
    } catch (error) {
        console.log(`${owner}/${repo}: NOT REACHABLE (${error.status} ${error.message})`);
    }
}
