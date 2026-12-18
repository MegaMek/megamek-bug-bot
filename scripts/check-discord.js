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

// Offline check that the Discord forms and menus the bot builds pass discord.js validation, and that the
// duplicate search reaches GitHub. Needs no tokens: npm run check

import * as discord from 'discord.js';
import { GitHub } from '../src/github.js';

const used = ['ActionRowBuilder', 'AttachmentBuilder', 'ButtonBuilder', 'ButtonStyle', 'Client', 'EmbedBuilder',
    'Events', 'FileUploadBuilder', 'GatewayIntentBits', 'LabelBuilder', 'MessageFlags', 'ModalBuilder',
    'PermissionFlagsBits', 'StringSelectMenuBuilder', 'TextInputBuilder', 'TextInputStyle', 'REST', 'Routes',
    'SlashCommandBuilder'];
const missing = used.filter((name) => discord[name] === undefined);
console.log(missing.length ? `Missing discord.js exports: ${missing}` : 'All discord.js exports present');

const { StringSelectMenuBuilder } = discord;
const { bugCommand, commandChoices, githubButton, githubForm, kindMenu, PANEL_TEXT, panelButtons, rejectForm, REPORT_KINDS, reportForm, RFE_PROGRAMS, rfeCommand, rfeForm, rfeMenu } = await import('../src/forms.js');
kindMenu().toJSON();
for (const choice of REPORT_KINDS) {
    const form = reportForm(choice).toJSON();
    if (form.components.length > 5 || form.title.length > 45) {
        throw new Error(`${choice.value}: ${form.components.length} fields, title "${form.title}"`);
    }
}
rejectForm('abcd1234').toJSON();
githubButton('abcd1234', null).toJSON();
githubForm('abcd1234', 'octocat').toJSON();
bugCommand('everyone').toJSON();
rfeCommand('everyone').toJSON();
rfeMenu().toJSON();
panelButtons().toJSON();
if (PANEL_TEXT.length > 2000) {
    throw new Error(`panel text is ${PANEL_TEXT.length} characters; Discord allows 2000`);
}
for (const program of RFE_PROGRAMS) {
    const form = rfeForm(program.value).toJSON();
    if (form.title.length > 45 || form.components.length > 5) {
        throw new Error(`rfe form for ${program.value} breaks Discord's limits`);
    }
}
const { REPOSITORIES } = await import('../src/issueBody.js');
new StringSelectMenuBuilder().setCustomId('bug-repo:abcd1234').setPlaceholder('Repository')
    .addOptions(Object.entries(REPOSITORIES).map(([value, repository]) => ({
        label: repository.display, value, default: value === 'megamek',
    }))).toJSON();
console.log('Forms and menus pass validation');

const command = new discord.SlashCommandBuilder().setName('bug').setDescription('Report a bug')
    .setDefaultMemberPermissions(discord.PermissionFlagsBits.Administrator).toJSON();
console.log(`/bug default_member_permissions: ${command.default_member_permissions} (Administrator is 8)`);

const github = new GitHub({ githubToken: '', githubOwner: 'MegaMek' });
console.log('Duplicate search for "MASC failure Edge reroll":');
console.log(await github.findSimilarIssues('megamek', 'MASC failure Edge reroll'));
