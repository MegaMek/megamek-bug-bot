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

// Shows what the bot would file for a bug-report zip or log, without Discord or GitHub:
//   npm run preview -- path\to\MegaMek-BugReport.zip

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { readAttachment } from './bundle.js';
import { buildIssue } from './issueBody.js';

const file = process.argv[2];
if (!file) {
    console.error('Usage: npm run preview -- <bug report .zip or .log>');
    process.exit(1);
}

const data = await readFile(file);
const contents = readAttachment(data, path.basename(file));
console.log(`Program guess: ${contents.programGuess ?? 'none'}`);
console.log(`Files: ${contents.entries.join(', ')}\n`);
console.log(buildIssue({
    title: '(title the player types)',
    whatWentWrong: '(what the player types)',
    expected: '(what the player types)',
    steps: '',
    systemInfo: contents.systemInfo,
    errorExcerpt: contents.errorExcerpt,
    attachment: { name: path.basename(file), url: 'https://example.invalid/stored-file', size: data.length },
    reporter: 'preview',
    approver: null,
}).body);
