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
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import { ask, Desk, requestProblem } from '../src/desk.js';
import { DraftStore } from '../src/drafts.js';
import { attempts, History } from '../src/history.js';
import { Review } from '../src/review.js';

const folders = [];
after(() => Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true }))));

const REPORT = { kind: 'program', repository: 'mekhq', title: 'Crash on new day', whatWentWrong: 'It stops',
    expected: 'A new day', steps: '', systemInfo: null, errorExcerpt: '', reporterId: '1', reporterName: 'radar',
    createdAt: '2027-01-01T10:00:00.000Z', attachments: [{ name: 'my log.txt', size: 3, summary: '' }] };

async function setUp({ dryRun = false, createIssue = null } = {}) {
    const folder = await mkdtemp(path.join(tmpdir(), 'bug-bot-'));
    folders.push(folder);
    const drafts = new DraftStore(folder);
    const history = new History(folder);
    const calls = { filed: [], stored: [], told: [], shown: [] };
    const github = {
        ownerOf: () => 'MegaMek',
        storeAttachment: async (name) => `https://files.invalid/${calls.stored.push(name)}`,
        createIssue: createIssue ?? (async (repository, issue) => {
            await new Promise((resolve) => setTimeout(resolve, 20));
            calls.filed.push({ repository, ...issue });
            return { number: 7, url: 'https://github.invalid/7' };
        }),
    };
    const review = new Review({ config: { dryRun }, drafts, github, history,
        tellReporter: async (draft, message) => calls.told.push(message) });
    const draft = await drafts.save(REPORT, [Buffer.from('log')]);
    await history.record('sent', { id: draft.id, who: 'radar', whoId: '1', what: 'Bug report: MekHQ',
        title: draft.title, repository: draft.repository });
    const show = async (shownDraft, outcome) => calls.shown.push(outcome.content);
    return { folder, drafts, history, review, calls, id: draft.id, show };
}

test('two approvals at once, Discord and dashboard, file one issue', async () => {
    const { review, calls, id, show, drafts, history } = await setUp();
    const results = await Promise.all([review.approve(id, 'one', 'discord', show),
        review.approve(id, 'two', 'dashboard', show), review.reject(id, 'no', 'three', 'discord', show)]);
    assert.deepEqual(results.map((result) => result.ok), [true, false, false]);
    assert.equal(calls.filed.length, 1);
    assert.match(calls.filed[0].body, /approved by one/);
    assert.deepEqual(calls.stored, [`${id}-1-my_log.txt`]);
    assert.equal(calls.told.length, 1);
    assert.match((await review.approve(id, 'late', 'discord', show)).message, /gone/);
    const [entry] = attempts(await history.events(), await drafts.list());
    assert.deepEqual([entry.status, entry.by, entry.via, entry.url],
        ['filed', 'one', 'discord', 'https://github.invalid/7']);
});

test('a report GitHub refuses keeps waiting and can be approved again', async () => {
    let isDown = true;
    const { review, calls, id, show, drafts, history } = await setUp({ createIssue: async () => {
        if (isDown) {
            throw new Error('GitHub is down');
        }
        return { number: 8, url: 'https://github.invalid/8' };
    } });
    await assert.rejects(review.approve(id, 'one', 'discord', show), /GitHub is down/);
    assert.equal(attempts(await history.events(), await drafts.list())[0].status, 'waiting');
    isDown = false;
    assert.equal((await review.approve(id, 'one', 'discord', show)).ok, true);
    assert.equal(calls.stored.length, 1);
});

test("a team post that can't be updated never gets a report filed twice", async () => {
    const { review, calls, id } = await setUp();
    const broken = async () => { throw new Error('Unknown Message'); };
    assert.equal((await review.approve(id, 'one', 'dashboard', broken)).ok, true);
    assert.equal((await review.approve(id, 'one', 'dashboard', broken)).ok, false);
    assert.equal(calls.filed.length, 1);
    assert.equal(calls.told.length, 1);
});

test('a dry run files nothing', async () => {
    const { review, calls, id, show } = await setUp({ dryRun: true });
    assert.equal((await review.approve(id, 'one', 'discord', show)).ok, true);
    assert.equal(calls.filed.length + calls.stored.length + calls.told.length, 0);
    assert.match(calls.shown[0], /Dry run/);
});

function run(folder, args, input = '') {
    return new Promise((resolve) => {
        const child = spawn(process.execPath, ['scripts/reports.js', ...args],
            { env: { ...process.env, DATA_DIRECTORY: folder } });
        let output = '';
        child.stdout.on('data', (data) => { output += data; });
        child.on('close', (code) => resolve({ code, output }));
        child.stdin.end(input);
    });
}

test('the dashboard command rejects through the running bot, with the reason as typed', async () => {
    const { folder, review, calls, id, show } = await setUp();
    const desk = new Desk(folder, (request) => review.reject(
        request.id, request.reason, request.by, 'dashboard', show));
    await desk.start();
    const timer = setInterval(() => desk.check(), 50);
    const reason = 'Already reported; see "#12" & `$(echo no)`';
    const { code, output } = await run(folder, ['reject', id, '--by', 'HammerGS'], `${reason}\n`);
    clearInterval(timer);
    assert.equal(code, 0, output);
    assert.equal(calls.shown[0], `Rejected by HammerGS: ${reason}`);
    const { reports } = JSON.parse((await run(folder, ['list', '--json'])).output);
    assert.deepEqual([reports[0].status, reports[0].reason, reports[0].via], ['rejected', reason, 'dashboard']);
});

test('with no bot answering, nothing is left behind to happen later', async () => {
    const { folder, id } = await setUp();
    const request = { action: 'approve', id, by: 'HammerGS' };
    assert.match((await ask(folder, request)).message, /isn't running/);
    let handled = 0;
    const desk = new Desk(folder, async () => { handled++; return { ok: true, message: '' }; });
    await desk.start();
    desk.isChecking = true;
    assert.match((await ask(folder, request, { pickUpMs: 300 })).message, /isn't answering/);
    desk.isChecking = false;
    const old = path.join(folder, 'desk', '00000000-0000-4000-8000-000000000000');
    await writeFile(`${old}.request`, JSON.stringify({ ...request, at: Date.now() - 60_000 }));
    await desk.check();
    assert.match(await readFile(`${old}.answer`, 'utf8'), /too old/);
    assert.equal(handled, 0);
});

test('requests are checked', () => {
    const good = { action: 'reject', id: '0123abcd', by: 'HammerGS', reason: 'x' };
    assert.equal(requestProblem(good), null);
    for (const bad of [{ action: 'delete' }, { id: '../../etc' }, { by: '@everyone' }, { by: '' }, { reason: ' ' },
        { reason: 'x'.repeat(1001) }]) {
        assert.notEqual(requestProblem({ ...good, ...bad }), null, JSON.stringify(bad));
    }
});

test('the history tells a finished report from one never finished', () => {
    const at = (minute) => new Date(Date.UTC(2027, 0, 1, 12, minute)).toISOString();
    const events = [
        { type: 'opened', at: at(0), whoId: '1', who: 'radar', what: 'Bug report: menu' },
        { type: 'opened', at: at(1), whoId: '1', who: 'radar', what: 'Bug report: MekHQ' },
        { type: 'opened', at: at(2), whoId: '2', who: 'ann', what: 'Idea: menu' },
        { type: 'refused', at: at(3), whoId: '1', who: 'radar', what: 'Bug report: MekHQ', reason: 'too big' },
        { type: 'opened', at: at(30), whoId: '2', who: 'ann', what: 'Idea: MegaMek' },
    ];
    const list = attempts(events, [], Date.UTC(2027, 0, 1, 12, 35));
    assert.deepEqual(list.map(({ who, what, status }) => [who, what, status]), [
        ['ann', 'Idea: MegaMek', 'filling in'],
        ['radar', 'Bug report: MekHQ', 'refused'],
        ['ann', 'Idea: menu', 'never finished'],
    ]);
});
