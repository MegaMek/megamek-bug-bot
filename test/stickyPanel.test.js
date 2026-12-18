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

import { isPanel, StickyPanel } from '../src/stickyPanel.js';

const BOT = 'bot-id';
let nextId = 100;

function post(authorId, isPanelPost = false) {
    const message = {
        id: String(nextId++), channelId: 'reports', author: { id: authorId },
        components: isPanelPost ? [{ components: [{ customId: 'panel-bug' }, { customId: 'panel-rfe' }] }] : [],
        deleted: false,
    };
    message.delete = async () => { message.deleted = true; };
    return message;
}

/** A channel whose messages.fetch returns newest first, like Discord's. */
function fakeClient(messages) {
    const channel = {
        sent: [],
        messages: { fetch: async () => {
            const live = messages.filter((message) => !message.deleted).reverse();
            return Object.assign(new Map(live.map((message) => [message.id, message])), {
                first: () => live[0],
                filter: (keep) => new Map(live.filter(keep).map((message) => [message.id, message])),
            });
        } },
        send: async (body) => { const message = post(BOT, true); messages.push(message); channel.sent.push(body); return message; },
    };
    return { channel, client: { user: { id: BOT }, channels: { fetch: async () => channel } } };
}

test('a panel is the bot\'s own post with the Report a bug button', () => {
    assert.equal(isPanel(post(BOT, true), BOT), true);
    assert.equal(isPanel(post(BOT, false), BOT), false, 'a review post has buttons, but not the panel\'s');
    assert.equal(isPanel(post('someone', true), BOT), false);
});

test('moving posts a new panel at the bottom and deletes the old one', async () => {
    const oldPanel = post(BOT, true);
    const messages = [oldPanel, post(BOT), post('staff')];
    const { channel, client } = fakeClient(messages);
    await new StickyPanel(client, 'reports').move();
    assert.equal(channel.sent.length, 1);
    assert.equal(oldPanel.deleted, true);
    assert.equal(isPanel(messages.filter((message) => !message.deleted).at(-1), BOT), true);
});

test('moving does nothing when the panel is already last', async () => {
    const messages = [post(BOT), post(BOT, true)];
    const { channel, client } = fakeClient(messages);
    await new StickyPanel(client, 'reports').move();
    assert.equal(channel.sent.length, 0);
});

test('a panel left behind by a restart is cleaned up too', async () => {
    const strays = [post(BOT, true), post(BOT, true)];
    const { channel, client } = fakeClient([strays[0], post(BOT), strays[1]]);
    await new StickyPanel(client, 'reports').move();
    assert.equal(channel.sent.length, 1);
    assert.equal(strays.every((message) => message.deleted), true);
});

test('the panel\'s own post does not set off another move', () => {
    const { client } = fakeClient([]);
    const panel = new StickyPanel(client, 'reports');
    let scheduled = 0;
    panel.scheduleMove = () => { scheduled++; };
    panel.onMessage(post(BOT, true));
    panel.onMessage({ ...post('staff'), channelId: 'elsewhere' });
    assert.equal(scheduled, 0);
    panel.onMessage(post(BOT));
    assert.equal(scheduled, 1);
});
