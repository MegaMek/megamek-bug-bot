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

// Keeps the Report a bug / Suggest a feature panel as the last post in the reports channel. Review posts and the
// daily reminder go to the same channel, so a pinned panel would scroll out of sight after a few reports. Whenever
// anything is posted there, the bot waits a moment, deletes its old panel and posts it again at the bottom.
//
// It keeps no state: the old panel is found among the channel's recent messages by its button. A bot may delete its
// own messages without Manage Messages, so it needs no extra permission.

import { PANEL_TEXT, panelButtons } from './forms.js';

/** How long to wait after a post before moving the panel, so a burst of posts moves it once. */
const SETTLE_MS = 5000;

/** How far back to look for old panels; enough to catch one left behind by a crash or a restart. */
const LOOK_BACK = 50;

/** Whether a message is one of this bot's panels. */
export function isPanel(message, botUserId) {
    if (message.author?.id !== botUserId) {
        return false;
    }
    for (const row of message.components ?? []) {
        for (const component of row.components ?? []) {
            if (component.customId === 'panel-bug') {
                return true;
            }
        }
    }
    return false;
}

export class StickyPanel {
    constructor(client, channelId) {
        this.client = client;
        this.channelId = channelId;
        this.timer = null;
        // Moves run one at a time, so two can never post two panels.
        this.running = Promise.resolve();
    }

    /** Called for every new message; moves the panel once things settle, unless the panel itself was the post. */
    onMessage(message) {
        if (message.channelId !== this.channelId || isPanel(message, this.client.user.id)) {
            return;
        }
        this.scheduleMove();
    }

    scheduleMove() {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.running = this.running.then(() => this.move()).catch((error) =>
                console.error(`${new Date().toISOString()} could not move the panel: ${error.message}`));
        }, SETTLE_MS);
    }

    /** Posts the panel at the bottom and removes every older copy. Does nothing if it is already last. */
    async move() {
        const channel = await this.client.channels.fetch(this.channelId);
        const recent = await channel.messages.fetch({ limit: LOOK_BACK });
        const newest = recent.first();
        const oldPanels = recent.filter((message) => isPanel(message, this.client.user.id));
        if (newest && isPanel(newest, this.client.user.id) && oldPanels.size === 1) {
            return;
        }
        await channel.send({ content: PANEL_TEXT, components: [panelButtons()], allowedMentions: { parse: [] } });
        for (const message of oldPanels.values()) {
            await message.delete().catch((error) => console.warn(`could not delete an old panel: ${error.message}`));
        }
        console.log(`${new Date().toISOString()} moved the panel to the bottom of the channel`);
    }
}
