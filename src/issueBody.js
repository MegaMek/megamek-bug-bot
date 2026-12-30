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

// Builds the issue in the same shape GitHub gives an issue filed through the repository's issue form, so a report
// from Discord reads like any other: one "### Label" section per form field, "_No response_" for empty ones. The
// labels below must match the templates' field labels:
//   bug   .github/ISSUE_TEMPLATE/bug_report.yml in megamek, megameklab and mekhq (MekBay has no form; it gets this)
//   data  .github/ISSUE_TEMPLATE/data_problem.yml in mm-data
//   rfe   .github/ISSUE_TEMPLATE/request_for_enhancement.yml in megamek, megameklab, mekhq and mm-launcher
//         (MekBay gets it too)
//   launcher  .github/ISSUE_TEMPLATE/bug_report.yml in mm-launcher

import { GITHUB_USERNAME } from './githubNames.js';

export const REPOSITORIES = {
    megamek: { name: 'megamek', display: 'MegaMek', template: 'bug' },
    megameklab: { name: 'megameklab', display: 'MegaMekLab', template: 'bug' },
    mekhq: { name: 'mekhq', display: 'MekHQ', template: 'bug' },
    'mm-data': { name: 'mm-data', display: 'MegaMek Data', template: 'data' },
    // MekBay's tracker uses no labels, and marks requests with "[RFE]" in the title instead.
    mekbay: { name: 'mekbay', display: 'MekBay', template: 'bug', bugLabels: false, rfeLabels: false,
        rfeTitlePrefix: '[RFE] ' },
    // The launcher's bug form sets only the type; its request form adds the RFE label as the others do.
    'mm-launcher': { name: 'mm-launcher', display: 'MegaMek Launcher', template: 'launcher', bugLabels: false,
        versionLabel: 'Launcher Version' },
};

const NO_RESPONSE = '_No response_';

/** GitHub refuses issue bodies over 65,536 characters. */
const MAX_BODY_LENGTH = 65_000;

/**
 * @param {object} report
 * @param {string} report.title
 * @param {string} report.whatWentWrong
 * @param {string} report.expected
 * @param {string} report.steps
 * @param {ReturnType<import('./systemInfo.js').parseSystemInfo>} report.systemInfo
 * @param {string} report.errorExcerpt
 * @param {{name: string, url: string, size: number}[] | {name: string, url: string, size: number} | null} report.attachment
 *        the stored files, one or several
 * @param {string} report.reporter the Discord name of the player
 * @param {string | null} report.approver the Discord name of the team member who approved it
 * @param {string | null} [report.githubUsername] the player's GitHub username, if they gave one
 * @param {'bug' | 'data' | 'rfe'} [report.template] which repository form to follow; bug when left out
 * @param {string} [report.requestKind] for an enhancement request: new feature, improvement, missing rule or errata
 * @param {string} [report.why] for an enhancement request: why it is worth doing
 * @param {string} [report.versionLabel] the form's version field, "MegaMek Suite Version" when left out
 * @returns {{title: string, body: string}}
 */
export function buildIssue(report) {
    const sections = { data: dataSections, rfe: rfeSections, launcher: launcherSections }[report.template]?.(report)
        ?? bugSections(report);

    let body = sections.map(([label, value]) => `### ${label}\n\n${value}`).join('\n\n');
    const approvedBy = report.approver ? `, approved by ${defuse(report.approver)}` : '';
    // A GitHub username the player gave is the one @mention left live, so GitHub subscribes them to the issue.
    const onGitHub = GITHUB_USERNAME.test(report.githubUsername ?? '') ? ` (@${report.githubUsername})` : '';
    body += `\n\n---\n<sub>Filed from the MegaMek Discord for ${defuse(report.reporter)}${onGitHub}${approvedBy}.`
        + '</sub>';

    if (body.length > MAX_BODY_LENGTH) {
        body = `${body.slice(0, MAX_BODY_LENGTH)}\n\n_(cut to fit GitHub's limit)_`;
    }
    return { title: defuse(report.title.trim()), body };
}

/**
 * mm-data's "Report a Data Problem" form. A report from the bot's data form fills every field. A program-bug
 * report the team moved here is mapped across instead: the title names the entry, "what went wrong" is what's
 * wrong, "expected" is what it should be, and the data kind and source are left for the team to fill in on
 * GitHub. The steps, version and log lines, which the form has no place for, follow at the end.
 */
function dataSections(report) {
    const system = report.systemInfo;
    const extras = [
        report.steps?.trim() ? `Steps to reproduce:\n\n${defuse(report.steps.trim())}` : '',
        system ? `Seen in ${system.program} ${system.version} on ${system.operatingSystem}.` : '',
    ].filter(Boolean);

    const sections = [
        ['What kind of data?', text(report.dataKind)],
        ['Which entry?', text(report.entry ?? report.title)],
        ['What\'s wrong', text(report.whatWentWrong)],
        ['What it should be', text(report.expected)],
        ['Source', text(report.source)],
        ['Screenshots or files', attachmentLine(report.attachment)],
        ['Before you submit', [
            '- [X] This report only contains one issue or request, and I haven\'t already reported it',
            '- [X] This is a data problem, not a program bug - if the program misbehaves with correct data, it '
                + 'belongs in MegaMek',
        ].join('\n')],
    ];
    if (extras.length) {
        sections.push(['From the Discord report', extras.join('\n\n')]);
    }
    if (report.errorExcerpt?.trim()) {
        sections.push(['Relevant log lines', codeBlock(report.errorExcerpt)]);
    }
    return sections;
}

/**
 * The suite's "Request an Enhancement" form. The version has no place in the Discord form and no zip to come from,
 * so it says so rather than reading as missing.
 */
function rfeSections(report) {
    return [
        ['What kind of request is this?', text(report.requestKind)],
        ['What would you like to see?', text(report.whatWentWrong)],
        ['Why is it worth doing?', text(report.why)],
        ['Reference material', attachmentLine(report.attachment)],
        [report.versionLabel ?? 'MegaMek Suite Version', report.systemInfo?.version ? text(report.systemInfo.version)
            : 'Not given (requested through Discord)'],
        ['Before you submit', (report.template === 'rfe' && report.versionLabel === 'Launcher Version' ? [
            '- [X] This request only contains one idea, and I haven\'t already asked for it',
            '- [X] This is about the launcher, not about MegaMek, MegaMekLab or MekHQ',
            '- [X] I have discussed this on the MegaMek Discord (optional)',
        ] : [
            '- [X] This report only contains one issue or request, and I haven\'t already reported it',
            '- [X] I am on the right repository - MegaMek for battles, MegaMekLab for unit design, MekHQ for '
                + 'campaigns, mm-data for unit and planet data',
            '- [X] I have discussed this on the MegaMek Discord (optional)',
        ]).join('\n')],
    ];
}

/**
 * mm-launcher's bug form. Its diagnostics zip is stored but not read, so the launcher version and install type are
 * left for the team, and any suite details the bot did find fill the shared fields.
 */
function launcherSections(report) {
    const system = report.systemInfo ?? {};
    return [
        ['What went wrong', text(report.whatWentWrong)],
        ['What you expected instead', text(report.expected)],
        ['Steps to reproduce', text(report.steps)],
        ['Attach your files', attachmentLine(report.attachment)],
        ['Relevant log lines', codeBlock(report.errorExcerpt)],
        ['Launcher Version', 'Not given (reported through Discord)'],
        ['How the launcher is installed', 'Not given (reported through Discord)'],
        ['Operating System', text(system.operatingSystem)],
        ['Java Version', text(system.java)],
        ['CPU', text(system.processor)],
        ['System memory', text(system.systemMemory)],
        ['Java max memory', text(system.javaMaxMemory)],
        ['Locale', text(system.locale)],
        ['Before you submit', [
            '- [X] This report only contains one issue, and I haven\'t already reported it',
            '- [X] This is a launcher problem (installing, updating, launching or managing copies), not a problem '
                + 'inside MegaMek, MegaMekLab or MekHQ',
            '- [X] I have asked about this on the MegaMek Discord (optional)',
        ].join('\n')],
    ];
}

function bugSections(report) {
    const system = report.systemInfo ?? {};
    // A data report the team moved to a program tracker keeps its source in the steps, the nearest field.
    const steps = [report.steps?.trim(), report.source?.trim() ? `Source: ${report.source.trim()}` : '']
        .filter(Boolean).join('\n\n');
    return [
        ['What went wrong', text(report.whatWentWrong)],
        ['What you expected instead', text(report.expected)],
        ['Steps to reproduce', text(steps)],
        ['Attach your files', attachmentLine(report.attachment)],
        ['Relevant log lines', codeBlock(report.errorExcerpt)],
        ['MegaMek Suite Version', text(system.version)],
        ['Operating System', text(system.operatingSystem)],
        ['Java Version', text(system.java)],
        ['CPU', text(system.processor)],
        ['Graphics card(s)', codeBlock((system.graphicsCards ?? []).join('\n'))],
        ['System memory', text(system.systemMemory)],
        ['Java max memory', text(system.javaMaxMemory)],
        ['Locale', text(system.locale)],
        ['Build', text(system.build)],
        ['Before you submit', [
            '- [X] This report only contains one issue or request, and I haven\'t already reported it',
            '- [X] I am on the right repository - MegaMek for battles, MegaMekLab for unit design, MekHQ for '
                + 'campaigns, mm-data for unit and planet data',
            '- [X] I have asked about this on the MegaMek Discord (optional)',
        ].join('\n')],
    ];
}

function text(value) {
    const trimmed = (value ?? '').trim();
    return trimmed ? defuse(trimmed) : NO_RESPONSE;
}

function codeBlock(value) {
    const trimmed = (value ?? '').trim();
    // A run of backticks in the log would close a fixed fence early, so the fence is always longer than any run.
    const longestRun = Math.max(2, ...(trimmed.match(/`+/g) ?? []).map((run) => run.length));
    const fence = '`'.repeat(longestRun + 1);
    return trimmed ? `${fence}text\n${trimmed}\n${fence}` : NO_RESPONSE;
}

/** One line per file: "[name](link) (3.2 MB, uploaded through Discord)". Takes one file or a list. */
function attachmentLine(attachments) {
    const files = [attachments ?? []].flat();
    if (files.length === 0) {
        return NO_RESPONSE;
    }
    return files.map((file) => {
        const size = file.size < 100 * 1024
            ? `${Math.max(1, Math.round(file.size / 1024))} KB`
            : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
        return `[${file.name}](${file.url}) (${size}, uploaded through Discord)`;
    }).join('\n');
}

/** Stops player text from pinging GitHub users or teams: "@name" becomes "@​name". */
function defuse(value) {
    return value.replace(/@(?=[A-Za-z0-9])/g, '@​');
}

/**
 * The issue a waiting report becomes.
 * @param {object} draft
 * @param {string[] | null} fileUrls the stored files' links, in the draft's order; null before they are stored
 * @param {string | null} approver
 */
export function issueForDraft(draft, fileUrls, approver) {
    const prefix = draft.kind === 'rfe' ? REPOSITORIES[draft.repository].rfeTitlePrefix ?? '' : '';
    return buildIssue({
        title: prefix && !draft.title.startsWith(prefix.trim()) ? `${prefix}${draft.title}` : draft.title,
        whatWentWrong: draft.whatWentWrong,
        expected: draft.expected,
        steps: draft.steps,
        systemInfo: draft.systemInfo,
        errorExcerpt: draft.errorExcerpt,
        attachment: (draft.attachments ?? []).map((file, index) => ({
            name: file.name, size: file.size, url: fileUrls?.[index] ?? '(stored when approved)',
        })),
        reporter: draft.reporterName,
        githubUsername: draft.githubUsername,
        approver,
        // A request keeps the request form wherever the team moves it.
        template: draft.kind === 'rfe' ? 'rfe' : REPOSITORIES[draft.repository].template,
        requestKind: draft.requestKind,
        why: draft.why,
        versionLabel: REPOSITORIES[draft.repository].versionLabel,
        entry: draft.entry,
        dataKind: draft.dataKind,
        source: draft.source,
    });
}
