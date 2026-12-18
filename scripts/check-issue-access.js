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

// Checks the token may create issues in a repository, without creating one: it sends an issue with no title,
// which GitHub refuses either way. 422 (title missing) means the token has access; 403 or 404 means it has not.
//   node --env-file=.env scripts/check-issue-access.js mm-data

import { Octokit } from '@octokit/rest';

const owner = process.env.GITHUB_OWNER || 'MegaMek';
const repo = process.argv[2];
if (!repo) {
    console.error('Usage: node --env-file=.env scripts/check-issue-access.js <repository>');
    process.exit(1);
}

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN, userAgent: 'megamek-bug-bot', log: { warn() {} } });
try {
    await octokit.request('POST /repos/{owner}/{repo}/issues', { owner, repo, title: '' });
    console.log(`${owner}/${repo}: unexpected success - check for a blank issue`);
} catch (error) {
    const verdict = error.status === 422 ? 'CAN file issues' : `CANNOT file issues (${error.status} ${error.message})`;
    console.log(`${owner}/${repo}: ${verdict}`);
}
