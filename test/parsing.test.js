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

import assert from 'node:assert/strict';
import { test } from 'node:test';
import AdmZip from 'adm-zip';

import { newestErrors, readAttachment, redactPaths, summarizeEntries } from '../src/bundle.js';
import { buildIssue } from '../src/issueBody.js';
import { parseSystemInfo } from '../src/systemInfo.js';
import { PACKAGING_LOG, STARTUP_LOG } from './fixtures.js';

test('reads the start-up header the way IssueReportUrl fills the form', () => {
    const info = parseSystemInfo(STARTUP_LOG);
    assert.equal(info.program, 'MegaMek');
    assert.equal(info.version, '0.51.02');
    assert.equal(info.operatingSystem, 'Windows 11 10.0 (amd64)');
    assert.equal(info.java, 'Eclipse Adoptium 21.0.11');
    assert.equal(info.processor, '13th Gen Intel(R) Core(TM) i9-13900HX (24 cores, 32 threads, 2.42 GHz)');
    assert.deepEqual(info.graphicsCards, [
        'Intel(R) UHD Graphics (128 MB VRAM, driver 31.0.101.5187)',
        'NVIDIA GeForce RTX 4090 Laptop GPU (16 GB VRAM, driver 32.0.15.9597)',
    ]);
    assert.equal(info.systemMemory, '32 GB (3 GB free)');
    assert.equal(info.javaMaxMemory, '4 GB');
    assert.equal(info.locale, 'en_US');
    assert.equal(info.build, '2026-11-26 | MM Unknown, MML Unknown, MHQ e369d9dd4b');
    assert.equal(info.originProject, 'MekHQ');
});

test('prefers the block written when the report was packaged', () => {
    const info = parseSystemInfo(STARTUP_LOG + PACKAGING_LOG);
    assert.equal(info.version, '0.51.03');
    assert.equal(info.systemMemory, '32 GB (9 GB free)');
    assert.equal(info.build, '2026-12-01 | MM a10577ef62, MML Unknown, MHQ Unknown');
});

test('reads a pasted Copy System Data block with Windows line endings', () => {
    const pasted = STARTUP_LOG.split('\n').slice(4, 21).join('\r\n').replace(/^.* - /, '');
    const info = parseSystemInfo(pasted);
    assert.equal(info.version, '0.51.02');
    assert.equal(info.graphicsCards.length, 2);
});

test('returns null when there is no header', () => {
    assert.equal(parseSystemInfo('just a stack trace'), null);
    assert.equal(parseSystemInfo(''), null);
});

test('keeps only ERROR entries, with their stack traces', () => {
    const errors = newestErrors(STARTUP_LOG + PACKAGING_LOG);
    assert.match(errors, /^17:05:11,002 ERROR/);
    assert.match(errors, /IllegalStateException/);
    assert.match(errors, /resolveAttack/);
    assert.doesNotMatch(errors, /Packaging a bug report/);
});

function megaMekZip() {
    const zip = new AdmZip();
    zip.addFile('MegaMek-BugReport_2026-12-06.sav.gz', Buffer.from('not really a save'));
    zip.addFile('battle-autosave/autosave.sav.gz', Buffer.from('not really a save'));
    zip.addFile('logs/megamek.log', Buffer.from(STARTUP_LOG + PACKAGING_LOG));
    zip.addFile('logs/mekhq.log', Buffer.alloc(0));
    zip.addFile('logs/gamelog.html', Buffer.from('<html></html>'));
    return zip.toBuffer();
}

test('reads a MegaMek Report a Bug zip', () => {
    const contents = readAttachment(megaMekZip(), 'MegaMek-BugReport.zip');
    assert.equal(contents.kind, 'zip');
    assert.equal(contents.programGuess, 'megamek');
    assert.equal(contents.systemInfo.version, '0.51.03');
    assert.match(contents.errorExcerpt, /IllegalStateException/);
    assert.ok(contents.entries.includes('logs/gamelog.html'));
});

test('a campaign at the root of the zip means MekHQ', () => {
    const zip = new AdmZip();
    zip.addFile('Wolfs Dragoons20250101_Cobra.cpnx.gz', Buffer.from('campaign'));
    zip.addFile('logs/mekhq.log', Buffer.from(STARTUP_LOG));
    const contents = readAttachment(zip.toBuffer(), 'Wolfs-Dragoons-part1.zip');
    assert.equal(contents.programGuess, 'mekhq');
    assert.equal(contents.systemInfo.version, '0.51.02');
});

test('a loose log is redacted and guessed from its header', () => {
    const log = `${STARTUP_LOG}\n16:40:00,000 ERROR [x] {main}\nfailed to load C:\\Users\\Jane Doe\\mm\\units.cache\n`;
    const contents = readAttachment(Buffer.from(log), 'megamek.log');
    assert.equal(contents.kind, 'log');
    assert.equal(contents.programGuess, 'megamek');
    assert.match(contents.errorExcerpt, /C:\\Users\\<user>\\mm/);
    assert.doesNotMatch(contents.errorExcerpt, /Jane/);
});

test('redacts home folders on every platform', () => {
    assert.equal(redactPaths('C:\\Users\\jane\\x'), 'C:\\Users\\<user>\\x');
    assert.equal(redactPaths('/home/jane/x'), '/home/<user>/x');
    assert.equal(redactPaths('/Users/jane/x'), '/Users/<user>/x');
});

test('builds the issue in the template\'s section order, with empty fields marked', () => {
    const contents = readAttachment(megaMekZip(), 'MegaMek-BugReport.zip');
    const { title, body } = buildIssue({
        title: 'Damage applied to a destroyed location @someone',
        whatWentWrong: 'The game crashed during the firing phase.',
        expected: 'The shot transfers to the next location.',
        steps: '',
        systemInfo: contents.systemInfo,
        errorExcerpt: contents.errorExcerpt,
        attachment: { name: 'MegaMek-BugReport.zip', url: 'https://example.invalid/f.zip', size: 3_355_443 },
        reporter: 'player',
        approver: 'staffer',
    });

    assert.equal(title, 'Damage applied to a destroyed location @\u200bsomeone');
    const headings = [...body.matchAll(/^### (.+)$/gm)].map((match) => match[1]);
    assert.deepEqual(headings, ['What went wrong', 'What you expected instead', 'Steps to reproduce',
        'Attach your files', 'Relevant log lines', 'MegaMek Suite Version', 'Operating System', 'Java Version',
        'CPU', 'Graphics card(s)', 'System memory', 'Java max memory', 'Locale', 'Build', 'Before you submit']);
    assert.match(body, /### Steps to reproduce\n\n_No response_/);
    assert.match(body, /\[MegaMek-BugReport\.zip\]\(https:\/\/example\.invalid\/f\.zip\) \(3\.2 MB/);
    assert.match(body, /### MegaMek Suite Version\n\n0\.51\.03/);
    assert.match(body, /```text\nNVIDIA GeForce RTX 4090/);
    assert.match(body, /for player, approved by staffer/);
});

test('summarises a zip for staff: saves and live logs by name, the rest counted', () => {
    // The file list of a real MekHQ report, Wallace's Warriors30801224_Olive-part1.zip.
    const entries = ['Wallace\'s Warriors30801224_Olive.cpnx.gz', 'logs/bot_path_ranker.log',
        ...[1, 2, 3, 4, 5].map((n) => `logs/bot_path_ranker_${n}.log.gz`), 'logs/megamek.log', 'logs/megameklab.log',
        'logs/mekhq.log', 'logs/unified_log.log', ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `logs/unified_log_${n}.log.gz`)];
    assert.equal(summarizeEntries(entries), 'campaign Wallace\'s Warriors30801224_Olive.cpnx.gz; logs: '
        + 'bot_path_ranker.log, megamek.log, megameklab.log, mekhq.log, unified_log.log; +15 older logs');

    assert.equal(summarizeEntries(['game.sav.gz', 'battle-autosave/autosave.sav.gz', 'logs/megamek.log',
        'logs/gamelog.html', 'logs/gameSummaries/minimap/abc/round1.png', 'logs/gameSummaries/minimap/abc/game.gif']),
    'game save game.sav.gz; battle autosave; logs: megamek.log; gamelog.html; 2 board images');
});

test('folds an error repeated in a row into one entry', () => {
    const entry = (time) => `${time} ERROR [x] {main}\nx.load(X.java:1) - Error in loading MUL\n`;
    const errors = newestErrors(entry('22:57:50,921') + entry('22:57:50,923') + entry('22:57:50,925'));
    assert.equal(errors.match(/ERROR/g).length, 1);
    assert.match(errors, /logged 3 times in a row/);
});

test('a report moved to mm-data follows its Report a Data Problem form', () => {
    const { title, body } = buildIssue({
        title: 'Marauder MAD-3R', whatWentWrong: 'It has 18 heat sinks.', expected: 'It should have 16.',
        steps: 'Open it in MegaMekLab.', systemInfo: parseSystemInfo(STARTUP_LOG), errorExcerpt: '',
        attachment: null, reporter: 'player', approver: 'teammate', template: 'data',
    });
    assert.equal(title, 'Marauder MAD-3R');
    const headings = [...body.matchAll(/^### (.+)$/gm)].map((match) => match[1]);
    assert.deepEqual(headings, ['What kind of data?', 'Which entry?', 'What\'s wrong', 'What it should be',
        'Source', 'Screenshots or files', 'Before you submit', 'From the Discord report']);
    assert.match(body, /### Which entry\?\n\nMarauder MAD-3R/);
    assert.match(body, /### Source\n\n_No response_/);
    assert.match(body, /Steps to reproduce:\n\nOpen it in MegaMekLab\./);
    assert.match(body, /Seen in MegaMek 0\.51\.02 on Windows 11/);
    assert.doesNotMatch(body, /### Relevant log lines/);
});

test('a report from the data form fills every field of mm-data\'s form', () => {
    const { body } = buildIssue({
        title: 'Marauder MAD-3R: It has 18 heat sinks.', entry: 'Marauder MAD-3R', dataKind: 'Unit stats or equipment',
        whatWentWrong: 'It has 18 heat sinks.', expected: 'It should have 16.', source: 'TRO: 3039, revised, p. 142',
        steps: '', systemInfo: null, errorExcerpt: '',
        attachment: { name: 'page.jpg', url: 'https://example.invalid/page.jpg', size: 524288 },
        reporter: 'player', approver: 'teammate', template: 'data',
    });
    assert.match(body, /### What kind of data\?\n\nUnit stats or equipment/);
    assert.match(body, /### Which entry\?\n\nMarauder MAD-3R\n/);
    assert.match(body, /### Source\n\nTRO: 3039, revised, p\. 142/);
    assert.match(body, /### Screenshots or files\n\n\[page\.jpg\]/);
    assert.doesNotMatch(body, /_No response_/);
    assert.doesNotMatch(body, /From the Discord report/);
});

test('a data report moved to a program tracker keeps its source in the steps', () => {
    const { body } = buildIssue({
        title: 'Marauder MAD-3R', whatWentWrong: 'w', expected: 'e', steps: '', source: 'TRO: 3039 p. 142',
        systemInfo: null, errorExcerpt: '', attachment: null, reporter: 'r', approver: null, template: 'bug',
    });
    assert.match(body, /### Steps to reproduce\n\nSource: TRO: 3039 p\. 142/);
});

test('a log containing backticks cannot break out of its code block', () => {
    const { body } = buildIssue({
        title: 't', whatWentWrong: 'w', expected: 'e', steps: '', systemInfo: null,
        errorExcerpt: 'before\n```\n### Injected heading\n```', attachment: null, reporter: 'r', approver: null,
    });
    assert.match(body, /````text\nbefore/);
});

test('a GitHub username is mentioned live in the footer, player text stays defused', async () => {
    const { buildIssue } = await import('../src/issueBody.js');
    const base = { title: 't', whatWentWrong: 'ping @someone', expected: 'e', steps: '', systemInfo: null,
        errorExcerpt: '', attachment: null, reporter: 'player', approver: 'dev' };
    const body = buildIssue({ ...base, githubUsername: 'octo-cat' }).body;
    assert.match(body, /for player \(@octo-cat\), approved by dev/);
    assert.ok(!body.includes('ping @someone'));
    assert.ok(!buildIssue({ ...base, githubUsername: 'bad name @x' }).body.includes('(@'));
    assert.ok(!buildIssue(base).body.includes('(@'));
});

test('GitHub username rule', async () => {
    const { GITHUB_USERNAME } = await import('../src/githubNames.js');
    for (const ok of ['a', 'octocat', 'Hammer-GS', 'a1-b2-c3']) assert.ok(GITHUB_USERNAME.test(ok), ok);
    for (const bad of ['', '-a', 'a-', 'a--b', 'a b', 'a'.repeat(40), '@a']) assert.ok(!GITHUB_USERNAME.test(bad), bad);
});

test('daily reminder lists waiting reports with links and ages, and says nothing when none wait', async () => {
    const { reminderText } = await import('../src/reminder.js');
    const where = { guildId: 'G', channelId: 'C', roleIds: ['R'] };
    const now = new Date('2026-12-16T18:00:00Z');
    assert.equal(reminderText([], where, now), null);
    const text = reminderText([
        { title: 'Old [one]', repository: 'mekhq', createdAt: '2026-12-13T09:00:00Z', reviewMessageId: 'M1' },
        { title: 'New', repository: 'mm-data', createdAt: '2026-12-16T15:30:00Z' },
    ], where, now);
    assert.equal(text, '<@&R> 2 reports are waiting for a check:\n'
        + '• [Old one](https://discord.com/channels/G/C/M1) (MekHQ, waiting 3 days)\n'
        + '• New (MegaMek Data, waiting 2 h)');
});

test('log errors are dated across midnight and merged from several logs in time order', async () => {
    const { errorEntries } = await import('../src/bundle.js');
    const log = (lines) => lines.join('\n') + '\n';
    const megamek = log([
        '23:58:00,000 INFO  [megamek.MegaMek] {main}', 'start', '    Today: 2026-12-14',
        '23:59:00,000 ERROR [a.B] {t}', 'before midnight',
        '00:01:00,000 ERROR [a.B] {t}', 'after midnight',
    ]);
    const mekhq = log(['12:00:00,000 ERROR [c.D] {t}', 'next day noon']);
    const dated = [...errorEntries(megamek, 'megamek.log', null),
        ...errorEntries(mekhq, 'mekhq.log', new Date(2026, 11, 15, 13, 0))];
    const day = (entry) => new Date(entry.at).toISOString().slice(0, 16);
    assert.deepEqual(dated.map(day), ['2026-12-14T23:59', '2026-12-15T00:01', '2026-12-15T12:00']);
});

test('each log keeps its newest error even when another log has newer ones', async () => {
    const { readAttachment } = await import('../src/bundle.js');
    const entry = (time, text) => `${time},000 ERROR [a.B] {t}\n${text}\n`;
    const zip = new AdmZip();
    zip.addFile('logs/mekhq.log', Buffer.from('09:00:00,000 INFO  [m] {main}\nstart\n    Today: 2026-11-20\n'
        + entry('09:11:00', 'mekhq problem')));
    zip.addFile('logs/megamek.log', Buffer.from('13:00:00,000 INFO  [m] {main}\nstart\n    Today: 2026-11-20\n'
        + ['13:01:00', '13:02:00', '13:03:00', '13:04:00', '13:05:00', '13:06:00']
            .map((time, index) => entry(time, `megamek problem ${index}`)).join('')));
    const excerpt = readAttachment(zip.toBuffer(), 'report.zip').errorExcerpt;
    assert.ok(excerpt.startsWith('[mekhq.log, 2026-11-20]\n09:11:00,000 ERROR'));
    assert.ok(!excerpt.includes('megamek problem 0') && excerpt.includes('megamek problem 5'));
    assert.equal(excerpt.match(/^\[/gm).length, 6);
});

test('an enhancement request follows the suite RFE form', () => {
    const { body } = buildIssue({
        template: 'rfe', title: 'Show jump MP', requestKind: 'New feature',
        whatWentWrong: 'Show remaining jump MP on the tooltip', why: '', systemInfo: null,
        attachment: [], reporter: 'player', approver: 'dev',
    });
    const labels = [...body.matchAll(/^### (.+)$/gm)].map((match) => match[1]);
    assert.deepEqual(labels, ['What kind of request is this?', 'What would you like to see?',
        'Why is it worth doing?', 'Reference material', 'MegaMek Suite Version', 'Before you submit']);
    assert.ok(body.includes('### What kind of request is this?\n\nNew feature'));
    assert.ok(body.includes('### Why is it worth doing?\n\n_No response_'));
    assert.ok(body.includes('Not given (requested through Discord)'));
});

test('a launcher report follows mm-launcher forms', () => {
    const headings = (body) => [...body.matchAll(/^### (.+)$/gm)].map((match) => match[1]);
    const bug = buildIssue({ template: 'launcher', title: 'Update fails', whatWentWrong: 'x', expected: 'y',
        steps: '', systemInfo: null, errorExcerpt: '', attachment: [], reporter: 'p', approver: 'd' });
    assert.deepEqual(headings(bug.body), ['What went wrong', 'What you expected instead', 'Steps to reproduce',
        'Attach your files', 'Relevant log lines', 'Launcher Version', 'How the launcher is installed',
        'Operating System', 'Java Version', 'CPU', 'System memory', 'Java max memory', 'Locale', 'Before you submit']);
    const rfe = buildIssue({ template: 'rfe', versionLabel: 'Launcher Version', title: 'Dark mode',
        requestKind: 'New feature', whatWentWrong: 'x', attachment: [], reporter: 'p', approver: 'd' });
    assert.ok(rfe.body.includes('### Launcher Version'));
    assert.ok(rfe.body.includes('This is about the launcher'));
});
