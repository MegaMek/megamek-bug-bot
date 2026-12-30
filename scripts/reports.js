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

// The reports, for the Hammers Forge dashboard. Run it in the bot's folder, as the bot's user:
//   node scripts/reports.js list [days] [--json]           every attempt, 30 days when left out
//   node --env-file=.env scripts/reports.js show <id>      a waiting report in full, as JSON
//   node scripts/reports.js approve <id> --by <name>       files it, through the running bot
//   node scripts/reports.js reject <id> --by <name>        the reason is read from standard input
// approve and reject answer with JSON, {ok, message, url}, and exit with 1 when ok is false.

import { ask } from '../src/desk.js';
import { DraftStore } from '../src/drafts.js';
import { attempts, History } from '../src/history.js';
import { issueForDraft } from '../src/issueBody.js';

const directory = process.env.DATA_DIRECTORY || 'data';
const rest = process.argv.slice(2);
const byAt = rest.indexOf('--by');
const by = byAt === -1 ? '' : rest.splice(byAt, 2)[1];
const isJson = rest.includes('--json');
const [action, value] = rest.filter((argument) => argument !== '--json');
const drafts = new DraftStore(directory);

if (action === 'list') {
    const days = Number(value ?? 30);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
        throw new Error('How many days? A whole number from 1 to 3650');
    }
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const reports = attempts(await new History(directory).events(), await drafts.list())
        .filter((report) => report.at >= since || report.status === 'waiting');
    if (isJson) {
        console.log(JSON.stringify({ reports }));
    } else {
        for (const { at, who, what, title, status, by: closer, url, reason, id } of reports) {
            console.log([at.slice(0, 16).replace('T', ' '), id ?? '-', status, who, title ?? what,
                closer && `by ${closer}`, url, reason].filter(Boolean).join(' | '));
        }
    }
} else if (action === 'show') {
    const loaded = await drafts.load(value ?? '');
    if (!loaded) {
        console.log(JSON.stringify({ ok: false, message: 'That draft is gone; was it dealt with already?' }));
        process.exitCode = 1;
    } else {
        const { loadConfig } = await import('../src/config.js');
        const { GitHub } = await import('../src/github.js');
        const { draft } = loaded;
        const { title, body } = issueForDraft(draft, null, null);
        console.log(JSON.stringify({ ok: true, id: draft.id, title, body, repository: draft.repository,
            who: draft.reporterName, at: draft.createdAt, files: draft.attachments ?? [],
            similar: await new GitHub(loadConfig()).findSimilarIssues(draft.repository, draft.title) }));
    }
} else if (action === 'approve' || action === 'reject') {
    let reason = '';
    if (action === 'reject') {
        for await (const chunk of process.stdin.setEncoding('utf8')) {
            reason += chunk;
        }
    }
    const answer = await ask(directory, { action, id: value, by, reason: reason.trim() });
    console.log(JSON.stringify(answer));
    process.exitCode = answer.ok ? 0 : 1;
} else {
    throw new Error('Use list, show, approve or reject; see the top of this file');
}
