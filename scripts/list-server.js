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
