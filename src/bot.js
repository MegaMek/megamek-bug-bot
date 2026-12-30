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

// The Discord side. The flow, as a player sees it:
//   1. They type /bug. A private message asks what they are reporting: a bug in MegaMek, MegaMekLab, MekHQ or
//      MekBay, or one of mm-data's kinds of data problem.
//   2. Their choice opens a form with that tracker's questions, ending in an optional file upload worded for it
//      (the Report a Bug zip for MegaMek and MekHQ, a photo of the page for data).
//   3. The bot reads any zip or log for the version, hardware and errors, and posts the draft in the team's channel
//      with likely duplicates, a repository picker and Approve / Reject buttons. The player's private message
//      becomes a thank-you.
//   4. Approve stores the files and files the issue. Reject asks the team for a reason and sends it to the player.
//      Nothing reaches GitHub without a team member's click.
// /rfe works the same way for enhancement requests: the program, then a form with the suite's "Request an
// Enhancement" questions, filed with the RFE label and type once the team approves.

import {
    ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, Client, EmbedBuilder, Events,
    GatewayIntentBits, MessageFlags, StringSelectMenuBuilder,
} from 'discord.js';

import { readAttachment, summarizeEntries } from './bundle.js';
import { loadConfig } from './config.js';
import { Desk } from './desk.js';
import { DraftStore } from './drafts.js';
import {
    DATA_MENU_VALUE, githubButton, githubForm, kindMenu, rejectForm, REPORT_KINDS, reportForm, rfeForm, rfeMenu,
} from './forms.js';
import { GitHub } from './github.js';
import { GITHUB_USERNAME, GitHubNames } from './githubNames.js';
import { History } from './history.js';
import { issueForDraft, REPOSITORIES } from './issueBody.js';
import { reminderText } from './reminder.js';
import { Review } from './review.js';
import { StickyPanel } from './stickyPanel.js';
import { parseSystemInfo } from './systemInfo.js';

/**
 * Files a report may carry: the Report a Bug zip, logs, saves, screenshots and photos, and data files. GitHub
 * refuses a bare .mtf or .blk, but the bot stores files itself, so those are fine here.
 */
const ACCEPTED_EXTENSIONS = ['.zip', '.log', '.txt', '.gz', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf',
    '.csv', '.xml', '.yml', '.yaml', '.mtf', '.blk', '.mul'];

/** Minutes without a ready Discord connection before the bot quits so its restart loop starts it fresh. */
const WATCHDOG_MINUTES = 10;

const config = loadConfig();
const github = new GitHub(config);
const drafts = new DraftStore(config.dataDirectory);
const githubNames = new GitHubNames(config.dataDirectory);
const history = new History(config.dataDirectory);
const review = new Review({ config, drafts, github, history, tellReporter });
const desk = new Desk(config.dataDirectory, onDeskRequest);

/**
 * GitHub usernames given with /bug github:, checked while the player fills in the form; the check runs in the
 * background because "/bug MekHQ" must open its form at once. Keyed by Discord id; each resolves to a note for the
 * thank-you message, empty when the name was saved.
 */
const githubChecks = new Map();

// GuildMessages (not the privileged message-content intent) tells the bot when anything is posted, for the panel.
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });
const panel = new StickyPanel(client, config.staffChannelId);
client.on(Events.MessageCreate, (message) => panel.onMessage(message));

client.once(Events.ClientReady, (readyClient) => {
    const elsewhere = Object.entries(config.repositoryOwners).map(([name, owner]) => `, ${name} to ${owner}`).join('');
    const mode = config.dryRun ? 'DRY RUN: nothing will be written to GitHub'
        : `filing to ${config.githubOwner}${elsewhere}`;
    console.log(`Logged in as ${readyClient.user.tag}; ${mode}`);
    // A connection check every minute, logged every 5, so a bot that has quietly lost Discord shows in the log.
    // Watchdog: if the connection has not been ready for 10 minutes, quit, and run-bot.cmd starts a fresh bot.
    let lastReady = Date.now();
    let checks = 0;
    setInterval(() => {
        const isReady = client.ws.status === 0;
        if (isReady) {
            lastReady = Date.now();
        }
        const minutesDown = Math.floor((Date.now() - lastReady) / 60_000);
        if (minutesDown >= WATCHDOG_MINUTES) {
            console.error(`${new Date().toISOString()} watchdog: not connected for ${minutesDown} minutes `
                + `(status ${client.ws.status}); quitting so the bot restarts`);
            process.exit(1);
        }
        checks++;
        if (!isReady || (checks % 5 === 0)) {
            console.log(`${new Date().toISOString()} connection: ${isReady ? 'ready' : `status ${client.ws.status}`}, `
                + `ping ${client.ws.ping} ms`);
        }
    }, 60 * 1000).unref();
    scheduleReminder();
    desk.start().catch((error) => console.error(`dashboard requests are off: ${error.message}`));
    // Puts the panel at the bottom on start, in case posts arrived while the bot was down.
    panel.scheduleMove();
});

client.on(Events.ShardDisconnect, (event) => console.warn(`${new Date().toISOString()} disconnected (${event.code})`));
client.on(Events.ShardReconnecting, () => console.warn(`${new Date().toISOString()} reconnecting`));
client.on(Events.ShardResume, () => console.log(`${new Date().toISOString()} reconnected`));
client.on(Events.Error, (error) => console.error(`${new Date().toISOString()} client error: ${error.message}`));

client.on(Events.InteractionCreate, async (interaction) => {
    const what = interaction.isChatInputCommand() ? `/${interaction.commandName}` : interaction.customId;
    console.log(`${new Date().toISOString()} ${what} from ${interaction.user.username} in channel ${interaction.channelId}`);
    try {
        if (interaction.isChatInputCommand() && interaction.commandName === 'bug') {
            await onBugCommand(interaction);
        } else if (interaction.isChatInputCommand() && interaction.commandName === 'rfe') {
            await onRfeCommand(interaction);
        } else if (interaction.isButton() && interaction.customId === 'panel-bug') {
            await onPanelBug(interaction);
        } else if (interaction.isButton() && interaction.customId === 'panel-rfe') {
            await onPanelRfe(interaction);
        } else if (interaction.isStringSelectMenu() && interaction.customId === 'rfe-program') {
            await onRfeProgramPicked(interaction);
        } else if (interaction.isModalSubmit() && interaction.customId.startsWith('rfe-form:')) {
            await onRfeForm(interaction);
        } else if (interaction.isStringSelectMenu() && interaction.customId === 'report-kind') {
            await onKindPicked(interaction);
        } else if (interaction.isModalSubmit() && interaction.customId.startsWith('report-form:')) {
            await onReportForm(interaction);
        } else if (interaction.isButton() && interaction.customId.startsWith('bug-github:')) {
            await onGitHubClicked(interaction);
        } else if (interaction.isModalSubmit() && interaction.customId.startsWith('bug-github-form:')) {
            await onGitHubUsername(interaction);
        } else if (interaction.isStringSelectMenu() && interaction.customId.startsWith('bug-repo:')) {
            await onRepositoryPicked(interaction);
        } else if (interaction.isButton() && interaction.customId.startsWith('bug-approve:')) {
            await onApprove(interaction);
        } else if (interaction.isButton() && interaction.customId.startsWith('bug-reject:')) {
            await onRejectClicked(interaction);
        } else if (interaction.isModalSubmit() && interaction.customId.startsWith('bug-reject-form:')) {
            await onRejectReason(interaction);
        }
    } catch (error) {
        console.error(error);
        if (interaction.isModalSubmit() && /^(report|rfe)-form:/.test(what)) {
            await history.record('failed', { ...player(interaction), what: attemptName(what), reason: error.message });
        }
        const isRfe = what === '/rfe' || what.startsWith('rfe-');
        const reply = {
            content: `Something jammed on our end (${error.message}). Try again in a moment, or file it on GitHub `
                + (isRfe ? 'instead: in the program, Help > Report a Bug, then the button for the program and '
                    + 'Request an Enhancement.'
                    : 'instead: in the program, Help > Report a Bug, then the button for the program it happened in.'),
            flags: MessageFlags.Ephemeral,
        };
        if (interaction.isRepliable()) {
            await (interaction.deferred || interaction.replied ? interaction.followUp(reply) : interaction.reply(reply))
                .catch(() => {});
        }
    }
});

/** Who, for the history. */
function player(interaction) {
    return { who: interaction.user.username, whoId: interaction.user.id };
}

/** What a form is for, from its id, e.g. "Bug report: MekHQ". */
function attemptName(formId) {
    const [form, value] = formId.split(':');
    if (form === 'rfe-form') {
        return `Idea: ${REPOSITORIES[value]?.display ?? value}`;
    }
    const kind = REPORT_KINDS.find((each) => each.value === value);
    return kind?.kind === 'data' ? `Data problem: ${kind.dataKind}` : `Bug report: ${kind?.commandName ?? value}`;
}

/** Opens a form and notes that the player got that far. */
async function openForm(interaction, form) {
    await interaction.showModal(form);
    await history.record('opened', { ...player(interaction), what: attemptName(form.data.custom_id) });
}

// ---- 1. The player: /bug, the choice, the form ----------------------------------------------------------------

/**
 * The checks /bug and /rfe share: the channel, and a github: username, which is checked in the background.
 * @returns {Promise<boolean>} whether the command may go on
 */
async function commandAllowed(interaction) {
    const command = `/${interaction.commandName}`;
    if (config.allowedChannelIds.length > 0 && !config.allowedChannelIds.includes(interaction.channelId)) {
        const channels = config.allowedChannelIds.map((id) => `<#${id}>`).join(', ');
        await interaction.reply({ content: `${command} works in ${channels} for now. Head over there and fire it `
            + 'again.', flags: MessageFlags.Ephemeral });
        return false;
    }

    const githubGiven = interaction.options.getString('github')?.trim().replace(/^@/, '');
    if (githubGiven) {
        if (!GITHUB_USERNAME.test(githubGiven)) {
            await interaction.reply({ content: `"${githubGiven}" can't be a GitHub username. Check it and fire `
                + `${command} again, or leave github out.`, flags: MessageFlags.Ephemeral });
            return false;
        }
        githubChecks.set(interaction.user.id, checkGitHubName(interaction.user.id, githubGiven));
    }
    return true;
}

async function onBugCommand(interaction) {
    if (!await commandAllowed(interaction)) {
        return;
    }

    // "/bug megamek" skips the menu and opens that form at once.
    const named = REPORT_KINDS.find((kind) => kind.value === interaction.options.getString('program'));
    if (named) {
        await openForm(interaction, reportForm(named));
        return;
    }

    const dataOnly = interaction.options.getString('program') === DATA_MENU_VALUE;
    await interaction.reply({
        content: dataOnly ? 'Thanks for helping the MekTechs! What kind of data is wrong?'
            : 'Thanks for helping the MekTechs! What are you reporting?',
        components: [kindMenu(dataOnly)],
        flags: MessageFlags.Ephemeral,
    });
    await history.record('opened', { ...player(interaction), what: 'Bug report: menu' });
}

/** The pinned post's Report a bug button: the same menu as /bug on its own. */
async function onPanelBug(interaction) {
    await interaction.reply({ content: 'Thanks for helping the MekTechs! What are you reporting?',
        components: [kindMenu()], flags: MessageFlags.Ephemeral });
    await history.record('opened', { ...player(interaction), what: 'Bug report: menu' });
}

/** The pinned post's Suggest a feature button: the same menu as /rfe on its own. */
async function onPanelRfe(interaction) {
    await interaction.reply({ content: 'Got an idea for the MekTechs? Which program is it for?',
        components: [rfeMenu()], flags: MessageFlags.Ephemeral });
    await history.record('opened', { ...player(interaction), what: 'Idea: menu' });
}

async function onKindPicked(interaction) {
    const choice = REPORT_KINDS.find((kind) => kind.value === interaction.values[0]);
    await openForm(interaction, reportForm(choice));
}

async function onReportForm(interaction) {
    const choice = REPORT_KINDS.find((kind) => kind.value === interaction.customId.split(':')[1]);
    const fileData = await receiveForm(interaction, 'Got it, packing up your report...', '/bug');
    if (!fileData) {
        return;
    }
    const report = choice.kind === 'data'
        ? dataReport(interaction, choice)
        : programReport(interaction, choice, formUploads(interaction), fileData);
    if (report) {
        await fileDraft(interaction, report, fileData);
    }
}

// ---- 1b. The player: /rfe, the program, the form -----------------------------------------------------------------

async function onRfeCommand(interaction) {
    if (!await commandAllowed(interaction)) {
        return;
    }
    // "/rfe MekHQ" skips the question.
    const program = interaction.options.getString('program');
    if (program) {
        await openForm(interaction, rfeForm(program));
        return;
    }
    await interaction.reply({ content: 'Got an idea for the MekTechs? Which program is it for?',
        components: [rfeMenu()], flags: MessageFlags.Ephemeral });
    await history.record('opened', { ...player(interaction), what: 'Idea: menu' });
}

async function onRfeProgramPicked(interaction) {
    await openForm(interaction, rfeForm(interaction.values[0]));
}

async function onRfeForm(interaction) {
    const fileData = await receiveForm(interaction, 'Got it, sending your idea to the team...', '/rfe');
    if (!fileData) {
        return;
    }
    await fileDraft(interaction, {
        kind: 'rfe',
        repository: interaction.customId.split(':')[1],
        title: interaction.fields.getTextInputValue('title'),
        requestKind: interaction.fields.getStringSelectValues('request-kind')[0],
        whatWentWrong: interaction.fields.getTextInputValue('request'),
        why: interaction.fields.getTextInputValue('why'),
        expected: '',
        steps: '',
        systemInfo: null,
        errorExcerpt: '',
        attachments: formUploads(interaction).map((upload) => ({ name: upload.name, size: upload.size, summary: '' })),
    }, fileData);
}

// ---- Shared by both forms ----------------------------------------------------------------------------------------

function formUploads(interaction) {
    return [...(interaction.fields.getUploadedFiles('files') ?? new Map()).values()];
}

/**
 * Acknowledges a submitted form, then checks and downloads its files.
 * @returns {Promise<Buffer[] | null>} the files, or null when they were refused and the player told why
 */
async function receiveForm(interaction, acknowledgement, command) {
    // A form opened from a menu replaces the menu's private message; one opened by "/bug megamek" or "/rfe MekHQ"
    // has no message yet, so it starts a private one.
    if (interaction.isFromMessage()) {
        await interaction.deferUpdate();
        await interaction.editReply({ content: acknowledgement, components: [] });
    } else {
        await interaction.reply({ content: acknowledgement, flags: MessageFlags.Ephemeral });
    }

    const uploads = formUploads(interaction);
    const problem = filesProblem(uploads);
    if (problem) {
        await history.record('refused', { ...player(interaction), what: attemptName(interaction.customId),
            reason: problem });
        await interaction.editReply(`${problem} Run ${command} again when you're ready.`);
        return null;
    }

    const fileData = [];
    for (const upload of uploads) {
        const response = await fetch(upload.url);
        if (!response.ok) {
            throw new Error(`could not download ${upload.name} (HTTP ${response.status})`);
        }
        fileData.push(Buffer.from(await response.arrayBuffer()));
    }
    return fileData;
}

/** Saves the draft, posts it for the team and thanks the player. */
async function fileDraft(interaction, report, fileData) {
    const githubNote = await githubChecks.get(interaction.user.id) ?? '';
    githubChecks.delete(interaction.user.id);
    let draft = await drafts.save({
        ...report,
        reporterId: interaction.user.id,
        reporterName: interaction.user.username,
        createdAt: new Date().toISOString(),
        // Given on an earlier report, so they need not give it again.
        githubUsername: await githubNames.get(interaction.user.id),
        channelId: interaction.channelId,
    }, fileData);
    await history.record('sent', { ...player(interaction), id: draft.id, what: attemptName(interaction.customId),
        title: draft.title, repository: draft.repository });
    const posted = await postForTeam(draft);
    // Kept so the post can be updated if the player adds their GitHub username afterwards.
    draft = await drafts.save({ ...draft, reviewMessageId: posted.id });

    await interaction.editReply(thanksMessage(draft, githubNote));
}

/** Saves a /bug github: name if GitHub knows it; otherwise returns a note for the player. */
async function checkGitHubName(discordId, username) {
    try {
        if (await github.userExists(username)) {
            await githubNames.set(discordId, username);
            return '';
        }
        return `\nGitHub has no account named "${username}", so it wasn't added.`;
    } catch (error) {
        console.warn(`Could not check GitHub user ${username}: ${error.message}`);
        return `\nCouldn't reach GitHub to check "${username}", so it wasn't added. Use the button to try again.`;
    }
}

/** The player's thank-you, with the optional GitHub username button. */
function thanksMessage(draft, githubNote = '') {
    const system = draft.systemInfo;
    const isRfe = draft.kind === 'rfe';
    const found = draft.kind === 'data' || isRfe ? ''
        : system ? ` From your files: ${system.program} ${system.version} on ${system.operatingSystem}.`
            : ' Your version and system details weren\'t in it, so the team may ask you for them.';
    const github = draft.githubUsername
        ? `\nWe'll mention you on GitHub as **${draft.githubUsername}**, so GitHub will tell you how it goes.`
        : `${githubNote}\nHave a GitHub account? Add your username and GitHub will tell you how it goes. Next time `
            + `you can give it with the command: /${isRfe ? 'rfe' : 'bug'} github:yourname. No account is needed.`;
    const what = isRfe ? 'idea a quick look' : 'report a quick check';
    return {
        content: `Thanks, MekWarrior! The MegaMek team will give your ${what}, then it goes to the `
            + `${REPOSITORIES[draft.repository].display} tracker.${found}${github}`,
        components: [githubButton(draft.id, draft.githubUsername)],
    };
}

async function onGitHubClicked(interaction) {
    const draftId = interaction.customId.split(':')[1];
    await interaction.showModal(githubForm(draftId, await githubNames.get(interaction.user.id)));
}

async function onGitHubUsername(interaction) {
    const username = interaction.fields.getTextInputValue('github').trim().replace(/^@/, '');
    if (username && !(GITHUB_USERNAME.test(username) && await github.userExists(username))) {
        await interaction.reply({ content: `GitHub has no account named "${username}". Check the spelling and try `
            + 'again.', flags: MessageFlags.Ephemeral });
        return;
    }
    await githubNames.set(interaction.user.id, username || null);

    const draftId = interaction.customId.split(':')[1];
    const loaded = await drafts.load(draftId);
    if (!loaded || loaded.draft.reporterId !== interaction.user.id) {
        // Already approved or rejected: the name still counts for their next report.
        await interaction.update({
            content: username ? `Saved. The team had already dealt with this report, so **${username}** will be `
                + 'mentioned from your next report on.' : 'Removed your GitHub username.',
            components: [],
        });
        return;
    }
    const draft = await drafts.save({ ...loaded.draft, githubUsername: username || null });
    await interaction.update(thanksMessage(draft));
    await refreshReview(draft);
}

/** Rewrites the team's post after the player changed their report's details. */
async function refreshReview(draft) {
    if (!draft.reviewMessageId) {
        return;
    }
    const channel = await client.channels.fetch(config.staffChannelId);
    const message = await channel.messages.fetch(draft.reviewMessageId).catch(() => null);
    if (message) {
        const similar = await github.findSimilarIssues(draft.repository, draft.title);
        await message.edit({ ...await reviewMessage(draft, similar), attachments: [] });
    }
}

function filesProblem(uploads) {
    const unreadable = uploads.find((upload) => !ACCEPTED_EXTENSIONS.some(
        (extension) => upload.name.toLowerCase().endsWith(extension)));
    if (unreadable) {
        return `The MekTechs can't use ${unreadable.name}. Attach the .zip from Help > Report a Bug, logs, `
            + 'screenshots, photos, PDFs or data files.';
    }
    const tooBig = uploads.find((upload) => upload.size > config.maxAttachmentBytes);
    if (tooBig) {
        return `${tooBig.name} is over ${config.maxAttachmentBytes / (1024 * 1024)} MB, too big to send this way. `
            + 'File this one on GitHub instead: in the program, Help > Report a Bug, then the button for the program '
            + 'it happened in.';
    }
    return null;
}

function programReport(interaction, choice, uploads, fileData) {
    const steps = interaction.fields.getTextInputValue('steps');
    // Every zip and log is read: the newest system block found wins, and their errors are pooled.
    let systemInfo = null;
    const errorExcerpts = [];
    const attachments = [];
    for (const [index, upload] of uploads.entries()) {
        const name = upload.name.toLowerCase();
        let summary = '';
        if (name.endsWith('.zip') || name.endsWith('.log') || name.endsWith('.txt')) {
            try {
                const contents = readAttachment(fileData[index], upload.name);
                systemInfo ??= contents.systemInfo;
                if (contents.errorExcerpt) {
                    errorExcerpts.push(contents.errorExcerpt);
                }
                summary = contents.kind === 'zip' ? summarizeEntries(contents.entries) : '';
            } catch (error) {
                // A file that is not really a zip is still stored for the team; it just adds no details.
                console.warn(`Could not read ${upload.name}: ${error.message}`);
            }
        }
        attachments.push({ name: upload.name, size: upload.size, summary });
    }
    // MegaMekLab has no zip: its players paste Copy System Data into the steps.
    systemInfo ??= parseSystemInfo(steps);

    return {
        kind: 'program',
        repository: choice.repository,
        title: interaction.fields.getTextInputValue('title'),
        whatWentWrong: interaction.fields.getTextInputValue('what-went-wrong'),
        expected: interaction.fields.getTextInputValue('expected'),
        steps,
        systemInfo,
        errorExcerpt: errorExcerpts.join('\n\n'),
        attachments,
    };
}

function dataReport(interaction, choice) {
    const entry = interaction.fields.getTextInputValue('entry').trim();
    const whatsWrong = interaction.fields.getTextInputValue('whats-wrong');
    // mm-data titles name the entry; the start of the problem tells it apart from other reports on the same unit.
    const firstLine = whatsWrong.trim().split(/\r?\n/)[0];
    const summary = firstLine.length > 70 ? `${firstLine.slice(0, 69)}…` : firstLine;
    const uploads = [...(interaction.fields.getUploadedFiles('files') ?? new Map()).values()];

    return {
        kind: 'data',
        repository: 'mm-data',
        title: summary ? `${entry}: ${summary}` : entry,
        entry,
        dataKind: choice.dataKind,
        whatWentWrong: whatsWrong,
        expected: interaction.fields.getTextInputValue('should-be'),
        source: interaction.fields.getTextInputValue('source'),
        steps: '',
        systemInfo: null,
        errorExcerpt: '',
        attachments: uploads.map((upload) => ({ name: upload.name, size: upload.size, summary: '' })),
    };
}

// ---- 2. The team's review -------------------------------------------------------------------------------------

async function postForTeam(draft) {
    const channel = await client.channels.fetch(config.staffChannelId);
    const similar = await github.findSimilarIssues(draft.repository, draft.title);
    return channel.send(await reviewMessage(draft, similar));
}

async function reviewMessage(draft, similar) {
    const system = draft.systemInfo;
    const isData = draft.kind === 'data';
    const isRfe = draft.kind === 'rfe';
    // A data problem has no version to show; its kind and source are what the team checks instead. A request has
    // neither: its kind and the case for it are.
    const detailFields = isRfe
        ? [
            { name: 'Kind of request', value: truncate(draft.requestKind, 1000), inline: true },
            { name: 'Why it is worth doing', value: truncate(draft.why, 1000) },
        ]
        : isData
        ? [
            { name: 'Kind of data', value: truncate(draft.dataKind, 1000), inline: true },
            { name: 'Should be', value: truncate(draft.expected, 1000) },
            { name: 'Source', value: truncate(draft.source, 1000) },
        ]
        : [
            { name: 'Version', value: system ? `${system.version} (${system.operatingSystem})` : 'Not found',
                inline: true },
            { name: 'Expected', value: truncate(draft.expected, 1000) },
        ];
    const files = draft.attachments ?? [];
    const embed = new EmbedBuilder()
        .setTitle(truncate(`${isData ? 'Data problem: ' : isRfe ? 'Enhancement request: ' : ''}${draft.title}`, 250))
        .setDescription(truncate(draft.whatWentWrong, 1500))
        .addFields(
            { name: 'Repository', value: REPOSITORIES[draft.repository].display, inline: true },
            { name: 'Reporter', value: `<@${draft.reporterId}>`
                + (draft.githubUsername ? `
GitHub: ${draft.githubUsername}` : ''), inline: true },
            ...detailFields,
            { name: files.length === 1 ? 'File' : 'Files', value: files.length
                ? truncate(files.map((file) => (file.summary ? `${file.name}: ${file.summary}` : file.name))
                    .join('\n'), 1000)
                : 'None' },
            { name: 'Possible duplicates', value: similar.length
                ? truncate(similar.map((issue) => `[#${issue.number}](${issue.url}) ${issue.title} (${issue.state})`)
                    .join('\n'), 1000)
                : 'None found' },
        )
        .setFooter({ text: `Draft ${draft.id}${config.dryRun ? ' | DRY RUN' : ''}` });

    const picker = new StringSelectMenuBuilder()
        .setCustomId(`bug-repo:${draft.id}`)
        .setPlaceholder('Repository')
        .addOptions(Object.entries(REPOSITORIES).map(([value, repository]) => ({
            label: repository.display, value, default: value === draft.repository,
        })));
    const buttons = [
        new ButtonBuilder().setCustomId(`bug-approve:${draft.id}`).setLabel('Approve and file')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`bug-reject:${draft.id}`).setLabel('Reject').setStyle(ButtonStyle.Danger),
    ];

    // The full issue as it will be filed, so the team can read it all before approving.
    const preview = new AttachmentBuilder(Buffer.from(issueForDraft(draft, null, 'pending').body), {
        name: `draft-${draft.id}.md`,
    });

    return {
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(picker), new ActionRowBuilder().addComponents(buttons)],
        files: [preview],
        allowedMentions: { parse: [] },
    };
}

/** Only members holding one of TEAM_ROLE_IDS (Developer, Engineer, Administrator) may pick, approve or reject. */
function isTeamMember(interaction) {
    const roles = interaction.member?.roles;
    const has = (id) => (Array.isArray(roles) ? roles.includes(id) : roles?.cache?.has(id) ?? false);
    return config.teamRoleIds.some(has);
}

async function refuseUnlessTeam(interaction) {
    if (isTeamMember(interaction)) {
        return false;
    }
    console.log(`${new Date().toISOString()} refused ${interaction.customId} for ${interaction.user.username}: `
        + 'not in a team role');
    await interaction.reply({ content: 'Only the MegaMek team can do that.',
        flags: MessageFlags.Ephemeral });
    return true;
}

async function onRepositoryPicked(interaction) {
    if (await refuseUnlessTeam(interaction)) {
        return;
    }
    const loaded = await drafts.load(interaction.customId.split(':')[1]);
    if (!loaded) {
        await interaction.reply({ content: 'That draft is gone.', flags: MessageFlags.Ephemeral });
        return;
    }
    const draft = await drafts.save({ ...loaded.draft, repository: interaction.values[0] });
    await interaction.deferUpdate();
    const similar = await github.findSimilarIssues(draft.repository, draft.title);
    await interaction.editReply({ ...await reviewMessage(draft, similar), attachments: [] });
}

async function onApprove(interaction) {
    if (await refuseUnlessTeam(interaction)) {
        return;
    }
    await interaction.deferUpdate();
    await answerReviewer(interaction, await review.approve(interaction.customId.split(':')[1],
        interaction.user.username, 'discord', (draft, outcome) => interaction.editReply(outcomeMessage(draft, outcome))));
}

/** Tells the reviewer, privately, when somebody else got there first. */
async function answerReviewer(interaction, { ok, message }) {
    if (!ok) {
        await interaction.followUp({ content: message, flags: MessageFlags.Ephemeral });
    }
}

/** The team's post once its report is dealt with: no buttons, and on a dry run the finished issue. */
function outcomeMessage(draft, { content, issue }) {
    return { content, components: [], allowedMentions: { parse: [] }, ...(issue && {
        files: [new AttachmentBuilder(Buffer.from(issue.body), { name: `issue-${draft.id}.md` })], attachments: [] }) };
}

/** What the dashboard asks for, through scripts/reports.js. */
function onDeskRequest({ action, id, by, reason }) {
    const showOutcome = async (draft, outcome) => {
        const channel = await client.channels.fetch(config.staffChannelId);
        const post = await channel.messages.fetch(draft.reviewMessageId);
        await post.edit(outcomeMessage(draft, outcome));
    };
    return action === 'approve' ? review.approve(id, by, 'dashboard', showOutcome)
        : review.reject(id, reason, by, 'dashboard', showOutcome);
}

async function onRejectClicked(interaction) {
    if (await refuseUnlessTeam(interaction)) {
        return;
    }
    const id = interaction.customId.split(':')[1];
    await interaction.showModal(rejectForm(id));
}

async function onRejectReason(interaction) {
    if (await refuseUnlessTeam(interaction)) {
        return;
    }
    await interaction.deferUpdate();
    await answerReviewer(interaction, await review.reject(interaction.customId.split(':')[1],
        interaction.fields.getTextInputValue('reason'), interaction.user.username, 'discord',
        (draft, outcome) => interaction.editReply(outcomeMessage(draft, outcome))));
}

// ---- The team's daily reminder -----------------------------------------------------------------------------------

/** Posts the reminder at REMINDER_TIME each day, then sets up the next one. */
function scheduleReminder() {
    if (!config.reminderTime) {
        return;
    }
    const next = new Date();
    next.setHours(config.reminderTime.hour, config.reminderTime.minute, 0, 0);
    if (next <= new Date()) {
        next.setDate(next.getDate() + 1);
    }
    setTimeout(async () => {
        try {
            await postReminder();
        } catch (error) {
            console.error(`${new Date().toISOString()} reminder failed: ${error.message}`);
        }
        scheduleReminder();
    }, next - new Date()).unref();
}

/** Lists the reports waiting for a check, with links to their review posts. Says nothing when none are waiting. */
async function postReminder() {
    const waiting = await drafts.list();
    console.log(`${new Date().toISOString()} reminder: ${waiting.length} waiting`);
    const text = reminderText(waiting, { guildId: config.discordGuildId, channelId: config.staffChannelId,
        roleIds: config.reminderRoleIds });
    if (!text) {
        return;
    }
    const channel = await client.channels.fetch(config.staffChannelId);
    await channel.send({ content: text, allowedMentions: { roles: config.reminderRoleIds },
        flags: MessageFlags.SuppressEmbeds });
}

// ---- 3. Telling the player ------------------------------------------------------------------------------------

/**
 * Accepted or rejected, the player hears it in the channel they reported from, tagged so Discord notifies them.
 * Never a direct message. The link preview is left off to keep the bug channel tidy.
 */
async function tellReporter(draft, message) {
    try {
        const channel = await client.channels.fetch(draft.channelId);
        await channel.send({ content: `<@${draft.reporterId}> ${message}`, flags: MessageFlags.SuppressEmbeds,
            allowedMentions: { users: [draft.reporterId] } });
    } catch (error) {
        // Most likely the bot lacks Send Messages in that channel. The team's post already shows the outcome.
        console.warn(`Could not tell ${draft.reporterName} in channel ${draft.channelId}: ${error.message}`);
    }
}

function truncate(value, length) {
    const text = (value ?? '').trim() || '-';
    return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

// A log-in that never finishes would get past the watchdog, which starts once the bot is ready.
const loginTimer = setTimeout(() => {
    console.error(`${new Date().toISOString()} watchdog: not logged in after ${WATCHDOG_MINUTES} minutes; quitting `
        + 'so the bot restarts');
    process.exit(1);
}, WATCHDOG_MINUTES * 60 * 1000);
client.once(Events.ClientReady, () => clearTimeout(loginTimer));
client.login(config.discordToken);
