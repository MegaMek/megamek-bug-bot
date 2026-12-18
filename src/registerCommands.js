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

// Registers /bug on the one server in DISCORD_GUILD_ID. Run once, and again after changing the command.

import { REST, Routes } from 'discord.js';
import { loadConfig } from './config.js';
import { bugCommand, rfeCommand } from './forms.js';

const config = loadConfig();

const rest = new REST().setToken(config.discordToken);
await rest.put(Routes.applicationGuildCommands(config.discordApplicationId, config.discordGuildId),
    { body: [bugCommand(config.commandVisibleTo).toJSON(), rfeCommand(config.commandVisibleTo).toJSON()] });
console.log(`Registered /bug and /rfe, visible to ${config.commandVisibleTo}`);
