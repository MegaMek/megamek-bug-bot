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

// Lists the server's roles and text channels with their ids, to fill in .env: npm run list-server
// Prints names and ids only; no tokens.

import { REST, Routes } from 'discord.js';

const rest = new REST().setToken(process.env.DISCORD_TOKEN);
const guild = process.env.DISCORD_GUILD_ID;
const roles = await rest.get(Routes.guildRoles(guild));
console.log('Roles (highest first):');
for (const role of roles.sort((a, b) => b.position - a.position)) {
    console.log(`  ${role.id}  ${role.name}`);
}
const channels = await rest.get(Routes.guildChannels(guild));
const categories = new Map(channels.filter((c) => c.type === 4).map((c) => [c.id, c.name]));
console.log('Text channels:');
for (const channel of channels.filter((c) => c.type === 0).sort((a, b) => a.position - b.position)) {
    console.log(`  ${channel.id}  #${channel.name}${channel.parent_id ? `  (in ${categories.get(channel.parent_id)})` : ''}`);
}
