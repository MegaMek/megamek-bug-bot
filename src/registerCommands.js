// Registers /bug on the one server in DISCORD_GUILD_ID. Run once, and again after changing the command.

import { REST, Routes } from 'discord.js';
import { loadConfig } from './config.js';
import { bugCommand, rfeCommand } from './forms.js';

const config = loadConfig();

const rest = new REST().setToken(config.discordToken);
await rest.put(Routes.applicationGuildCommands(config.discordApplicationId, config.discordGuildId),
    { body: [bugCommand(config.commandVisibleTo).toJSON(), rfeCommand(config.commandVisibleTo).toJSON()] });
console.log(`Registered /bug and /rfe, visible to ${config.commandVisibleTo}`);
