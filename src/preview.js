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
