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

// The menu and forms players and the team see. Kept apart from bot.js so scripts/check-discord.js can validate
// them without logging in.

import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, FileUploadBuilder, PermissionFlagsBits, SlashCommandBuilder, LabelBuilder, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder,
    TextInputStyle,
} from 'discord.js';

import { REPOSITORIES } from './issueBody.js';

/**
 * The choices in the "What are you reporting?" menu. A program bug goes to its own tracker; every data problem
 * goes to mm-data, and its kind answers mm-data's "What kind of data?" question.
 */
export const REPORT_KINDS = [
    { value: 'megamek', commandName: 'MegaMek', kind: 'program', repository: 'megamek', label: 'MegaMek: something broke in a game',
        description: 'Crashes, rules applied wrong, the board or bots misbehaving',
        filesHint: 'In MegaMek, Help > Report a Bug saves a .zip of your game and logs. Add screenshots too.' },
    { value: 'megameklab', commandName: 'MegaMekLab', kind: 'program', repository: 'megameklab',
        label: 'MegaMekLab: something broke designing a unit',
        description: 'Construction rules, record sheets, the editor misbehaving',
        filesHint: 'Screenshots, and the unit file (.mtf or .blk) you were working on.',
        stepsHint: 'Numbered steps from the start. Then paste Help > Report a Bug > Copy System Data.' },
    { value: 'mekhq', commandName: 'MekHQ', kind: 'program', repository: 'mekhq', label: 'MekHQ: something broke in a campaign',
        description: 'Personnel, repairs, finances, contracts, anything in a campaign',
        filesHint: 'In MekHQ, Help > Report a Bug saves a .zip of your campaign and logs. Add screenshots too.',
        stepsHint: 'With the zip attached, "Load the campaign and advance a day" is enough.' },
    { value: 'mekbay', commandName: 'MekBay', kind: 'program', repository: 'mekbay', label: 'MekBay: something broke on the website',
        description: 'The online unit database',
        filesHint: 'Screenshots of what you saw.',
        stepsHint: 'The page you were on and what you clicked, and your browser or phone.' },
    { value: 'mm-launcher', commandName: 'MegaMek Launcher', kind: 'program', repository: 'mm-launcher',
        label: 'Launcher: installing, updating or starting',
        description: 'Installing, updating, launching or managing copies',
        filesHint: 'The diagnostics .zip from the launcher\'s Report a bug, and screenshots.',
        stepsHint: 'What you clicked in the launcher, e.g. "Install MekHQ, then press Update".' },
    { value: 'data-unit-stats', commandName: 'mm-data: unit stats or equipment', kind: 'data', dataKind: 'Unit stats or equipment',
        label: 'Unit stats or equipment are wrong', description: 'Armor, weapons, heat sinks, tonnage...' },
    { value: 'data-unit-fluff', commandName: 'mm-data: unit fluff', kind: 'data', dataKind: 'Unit fluff', label: 'Unit fluff is wrong',
        description: 'History, manufacturers, descriptions' },
    { value: 'data-quirks', commandName: 'mm-data: quirks', kind: 'data', dataKind: 'Quirks', label: 'Quirks are wrong',
        description: 'A unit\'s positive or negative quirks' },
    { value: 'data-sprite', commandName: 'mm-data: sprite or image', kind: 'data', dataKind: 'Sprite or image', label: 'A sprite or image is wrong',
        description: 'Unit sprites, portraits, artwork' },
    { value: 'data-planet', commandName: 'mm-data: planetary system', kind: 'data', dataKind: 'Planetary system', label: 'A planetary system is wrong',
        description: 'Planets, factions, positions, dates' },
    { value: 'data-other', commandName: 'mm-data: something else', kind: 'data', dataKind: 'Something else', label: 'Other data is wrong',
        description: 'Any other data file' },
];

/** The most files a player may add to one report. */
export const MAX_FILES = 5;

/** "/bug mm-data": the data choices only, as a menu, for players who don't yet know which kind it is. */
export const DATA_MENU_VALUE = 'mm-data';

/**
 * The choices for the command's optional "program" option: the menu's choices, plus plain mm-data placed before
 * the data kinds, so "/bug mm-data" works and typing "mm" lists them all.
 */
export function commandChoices() {
    const choices = REPORT_KINDS.map(({ value, commandName }) => ({ name: commandName, value }));
    const firstData = REPORT_KINDS.findIndex((kind) => kind.kind === 'data');
    choices.splice(firstData, 0, { name: 'mm-data (MegaMek Data)',
        value: DATA_MENU_VALUE });
    return choices;
}

/**
 * The /bug command. Both options are optional: /bug alone asks what is being reported; "/bug MekHQ" goes straight
 * to that form; "github:" adds the player's GitHub username, remembered for later reports.
 * @param {'administrators' | 'moderators' | 'everyone'} visibleTo
 */
export function bugCommand(visibleTo) {
    return new SlashCommandBuilder()
        .setName('bug')
        .setDescription('Report a bug in MegaMek, MegaMekLab, MekHQ or MekBay, or wrong unit or planet data')
        // While testing, only administrators (or moderators) see /bug. Server Settings > Integrations can still
        // grant it to a test role; null opens it to everyone.
        .setDefaultMemberPermissions({
            administrators: PermissionFlagsBits.Administrator,
            moderators: PermissionFlagsBits.ManageMessages,
            everyone: null,
        }[visibleTo])
        .addStringOption((option) => option.setName('program')
            .setDescription('Skip the question: the program, or the kind of wrong data')
            .addChoices(...commandChoices()))
        .addStringOption((option) => option.setName('github')
            .setDescription('Your GitHub username, so GitHub tells you how it goes. Remembered for next time.')
            .setMinLength(1).setMaxLength(39));
}

/** The "What are you reporting?" menu; dataOnly for /bug mm-data. */
export function kindMenu(dataOnly = false) {
    const kinds = dataOnly ? REPORT_KINDS.filter((kind) => kind.kind === 'data') : REPORT_KINDS;
    const menu = new StringSelectMenuBuilder()
        .setCustomId('report-kind')
        .setPlaceholder('Choose one')
        .addOptions(kinds.map(({ value, label, description }) => ({ value, label, description })));
    return new ActionRowBuilder().addComponents(menu);
}

/** The form for a menu choice. */
export function reportForm(choice) {
    return choice.kind === 'data' ? dataForm(choice) : programForm(choice);
}

/** The questions of the suite's bug_report.yml, five at most as Discord allows. */
function programForm(choice) {
    const display = REPOSITORIES[choice.repository].display;
    return new ModalBuilder().setCustomId(`report-form:${choice.value}`).setTitle(`Report a ${display} bug`)
        .addLabelComponents(
            // Minimum lengths keep out one-line reports the team can't act on; Discord keeps the text typed so far
            // and tells the player how much more it needs.
            textField('title', 'Title', 'A short summary, e.g. "MASC failure ignores Edge"', TextInputStyle.Short,
                true, 120, 10),
            textField('what-went-wrong', 'What went wrong',
                'Which unit, which phase, what you did and what happened.', TextInputStyle.Paragraph, true, 4000, 50,
                'My Atlas AS7-D hit a Locust with its AC/20 in the firing phase, and the Locust took no damage.'),
            textField('expected', 'What you expected instead',
                'What should have happened, and why. For a rule: book, edition and page.', TextInputStyle.Paragraph,
                // Short answers such as "No error." are complete for a crash; 8 lets them through (closed issues,
                // 2026-12-18: a 20 minimum would have turned away 6% of reports that were fixed).
                true, 4000, 8, 'The Locust takes 20 damage to the hit location (Total Warfare, p. 113).'),
            // Required, but "Load save" is enough when a save is attached: 132 of the 188 fixed reports with no
            // steps had files.
            textField('steps', 'Steps to reproduce',
                choice.stepsHint ?? 'With a save attached, "Load the save and end the turn" is enough.',
                TextInputStyle.Paragraph, true, 4000, 8,
                '1. Load the attached save\n2. Select the Atlas\n3. Fire the AC/20 at the Locust'),
            filesField('Your files', choice.filesHint),
        );
}

/** The questions of mm-data's data_problem.yml; the kind of data was the player's menu choice. */
function dataForm(choice) {
    return new ModalBuilder().setCustomId(`report-form:${choice.value}`).setTitle('Report a data problem')
        .addLabelComponents(
            textField('entry', 'Which unit, planet or file?', 'The exact name, e.g. Marauder MAD-3R',
                TextInputStyle.Short, true, 150, 3),
            textField('whats-wrong', 'What\'s wrong', 'What the data says now, and where you saw it.',
                TextInputStyle.Paragraph, true, 4000, 20,
                'The left arm has 2 Medium Lasers in MegaMekLab and on the record sheet.'),
            textField('should-be', 'What it should be', 'What it should say instead.', TextInputStyle.Paragraph,
                true, 4000, 5, 'One Medium Laser and one Small Laser in the left arm.'),
            textField('source', 'Source', 'Book, edition and page. Canon data isn\'t changed without a source.',
                TextInputStyle.Short, true, 300, 5, 'Technical Readout: 3025, p. 98'),
            filesField('Photo or screenshot', 'A photo of the page, a screenshot, or the data file. Optional.'),
        );
}

/**
 * The buttons on the pinned post in the reports channel. Players there cannot send messages, and Discord then also
 * hides the box slash commands are typed in, so these start the same menus as /bug and /rfe.
 */
export function panelButtons() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('panel-bug').setStyle(ButtonStyle.Primary).setLabel('Report a bug'),
        new ButtonBuilder().setCustomId('panel-rfe').setStyle(ButtonStyle.Secondary).setLabel('Suggest a feature'),
    );
}

/**
 * The text of the pinned post above the panel buttons, in the order a player arrives: Help > Report a Bug in the
 * game has already saved the .zip, the GitHub step put them off, and the game's Discord button sent them here.
 */
export const PANEL_TEXT = [
    '## Found a bug?',
    'No GitHub account? Report it here, and the MegaMek team files it on GitHub for you.',
    '',
    'Came from Help > Report a Bug in the game? Keep the .zip it saved. It holds your save and logs, and it\'s the '
        + 'most useful thing you can send.',
    '1. Press **Report a bug** and pick the program.',
    '2. Say what happened, and attach the .zip in the form (up to 25 MB per file).',
    '3. A member of the team checks it and files it.',
    '',
    'No .zip? In MegaMek or MekHQ, Help > Report a Bug saves one. Wrong unit or planet data needs no .zip: give the '
        + 'book, edition and page. One bug per report, please.',
    '## Got an idea?',
    'Requests for enhancement (RFEs) go here too: a new feature, or a better way to do something.',
    '1. Press **Suggest a feature** and pick the program.',
    '2. Say what you\'d like and why it helps.',
    '3. A member of the team checks it and files it.',
    '',
    "-# Everything the bot says to you is private, and you'll only hear back if something isn't filed.",
].join('\n');

/** The optional button on the player's thank-you message. */
export function githubButton(draftId, current) {
    return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`bug-github:${draftId}`)
        .setStyle(ButtonStyle.Secondary)
        .setLabel(current ? 'Change your GitHub username' : 'Add your GitHub username (optional)'));
}

/** Asks for the player's GitHub username; left empty, the bot forgets it. */
export function githubForm(draftId, current) {
    const input = new TextInputBuilder().setCustomId('github').setStyle(TextInputStyle.Short).setRequired(false)
        .setMaxLength(39).setPlaceholder('e.g. octocat');
    if (current) {
        input.setValue(current);
    }
    return new ModalBuilder().setCustomId(`bug-github-form:${draftId}`).setTitle('Your GitHub username')
        .addLabelComponents(new LabelBuilder().setLabel('GitHub username')
            .setDescription('We\'ll mention you on the issue so GitHub notifies you. Leave empty to remove it.')
            .setTextInputComponent(input));
}

// ---- Enhancement requests (/rfe) --------------------------------------------------------------------------------

/** The programs that take enhancement requests; mm-data has no request form. */
export const RFE_PROGRAMS = [
    { value: 'megamek', label: 'MegaMek', description: 'Battles, rules, the board, bots' },
    { value: 'megameklab', label: 'MegaMekLab', description: 'Designing units, record sheets' },
    { value: 'mekhq', label: 'MekHQ', description: 'Campaigns: personnel, repairs, finances, contracts' },
    { value: 'mekbay', label: 'MekBay', description: 'The online unit database' },
    { value: 'mm-launcher', label: 'MegaMek Launcher', description: 'Installing, updating and starting the games' },
];

/** The answers to the RFE form's "What kind of request is this?", word for word. */
export const RFE_KINDS = ['New feature', 'Improvement to an existing feature',
    'Implementation of a missing official rule', 'Implementation of errata'];

/**
 * The /rfe command: /rfe alone asks which program; "/rfe MekHQ" goes straight to the form; "github:" as for /bug.
 * @param {'administrators' | 'moderators' | 'everyone'} visibleTo
 */
export function rfeCommand(visibleTo) {
    return new SlashCommandBuilder()
        .setName('rfe')
        .setDescription('Suggest a new feature or improvement for MegaMek, MegaMekLab, MekHQ, MekBay or the launcher')
        .setDefaultMemberPermissions({
            administrators: PermissionFlagsBits.Administrator,
            moderators: PermissionFlagsBits.ManageMessages,
            everyone: null,
        }[visibleTo])
        .addStringOption((option) => option.setName('program')
            .setDescription('Skip the question: which program it is for')
            .addChoices(...RFE_PROGRAMS.map(({ label, value }) => ({ name: label, value }))))
        .addStringOption((option) => option.setName('github')
            .setDescription('Your GitHub username, so GitHub tells you how it goes. Remembered for next time.')
            .setMinLength(1).setMaxLength(39));
}

/** "Which program is it for?" */
export function rfeMenu() {
    return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
        .setCustomId('rfe-program')
        .setPlaceholder('Choose one')
        .addOptions(RFE_PROGRAMS.map(({ value, label, description }) => ({ value, label, description }))));
}

/** The questions of the suite's request_for_enhancement.yml, five at most as Discord allows. */
export function rfeForm(program) {
    const display = REPOSITORIES[program].display;
    const kinds = new StringSelectMenuBuilder().setCustomId('request-kind').setRequired(true)
        .setPlaceholder('Choose one')
        .addOptions(RFE_KINDS.map((kind) => ({ label: kind, value: kind })));
    return new ModalBuilder().setCustomId(`rfe-form:${program}`).setTitle(`Suggest an idea for ${display}`)
        .addLabelComponents(
            textField('title', 'Title', 'A short summary, e.g. "Show remaining jump MP on the unit tooltip"',
                TextInputStyle.Short, true, 120, 10),
            new LabelBuilder().setLabel('What kind of request is this?')
                .setDescription('Pick the closest one.').setStringSelectMenuComponent(kinds),
            textField('request', 'What would you like to see?',
                'Describe it fully. For rules or errata: book, edition, page, and the text.',
                TextInputStyle.Paragraph, true, 4000, 50,
                'Show how much jump MP a unit has left on its tooltip during the movement phase.'),
            textField('why', 'Why is it worth doing?',
                'What problem it solves and who it helps. A rules citation is answer enough.',
                TextInputStyle.Paragraph, false),
            filesField('Reference material', 'Sketches, screenshots, tables or a rulebook page. Optional.'),
        );
}

/** The team's reason for a rejection, sent to the player. */
export function rejectForm(draftId) {
    return new ModalBuilder().setCustomId(`bug-reject-form:${draftId}`).setTitle('Reject this report')
        .addLabelComponents(textField('reason', 'Reason, posted for the player',
            'Shown in the bug channel. e.g. Already reported as #1234, or: that is the rule (TW p. 99)',
            TextInputStyle.Paragraph,
            true, 1000));
}

/**
 * @param {number} [minLength] the fewest characters Discord accepts; 0 for none
 * @param {string} [placeholder] a grey example shown in the empty box
 */
function textField(id, label, description, style, isRequired, maxLength = 4000, minLength = 0, placeholder = '') {
    const input = new TextInputBuilder().setCustomId(id).setStyle(style).setRequired(isRequired)
        .setMaxLength(maxLength);
    if (minLength > 0) {
        input.setMinLength(minLength);
    }
    if (placeholder) {
        input.setPlaceholder(placeholder);
    }
    return new LabelBuilder().setLabel(label).setDescription(description).setTextInputComponent(input);
}

function filesField(label, description) {
    return new LabelBuilder().setLabel(label).setDescription(description).setFileUploadComponent(
        new FileUploadBuilder().setCustomId('files').setRequired(false).setMinValues(0).setMaxValues(MAX_FILES));
}
