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

// Posts the Report a bug / Suggest a feature buttons to the reports channel and pins them. Players there cannot
// send messages, which in Discord also hides the box slash commands are typed in, so the buttons are how they start.
// Uses Discord's REST API only, so it is safe to run while the bot is running elsewhere.
//
//   node --env-file=.env scripts/post-panel.js [channel id]     (default: STAFF_CHANNEL_ID, the reports channel)
//   node --env-file=.env scripts/post-panel.js --edit <message id> [channel id]   rewrites the posted panel

import { REST, Routes } from 'discord.js';
import { PANEL_TEXT, panelButtons } from '../src/forms.js';

const args = process.argv.slice(2);
const editIndex = args.indexOf('--edit');
const editId = editIndex >= 0 ? args.splice(editIndex, 2)[1] : null;
const channelId = args[0] ?? process.env.STAFF_CHANNEL_ID;
if (!process.env.DISCORD_TOKEN || !channelId) {
    console.error('Needs DISCORD_TOKEN and a channel: run with --env-file=.env, and pass a channel id if STAFF_CHANNEL_ID is empty.');
    process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
const body = { content: PANEL_TEXT, components: [panelButtons().toJSON()], allowed_mentions: { parse: [] } };
if (editId) {
    await rest.patch(Routes.channelMessage(channelId, editId), { body });
    console.log(`Updated the panel in message ${editId}.`);
    process.exit(0);
}
const message = await rest.post(Routes.channelMessages(channelId), { body });
console.log(`Posted the panel as message ${message.id}.`);
try {
    await rest.put(Routes.channelMessagesPin(channelId, message.id));
    console.log('Pinned it.');
} catch (error) {
    console.log(`Could not pin it (${error.message}). Pin it by hand: hover the post, ... > Pin Message.`);
}
