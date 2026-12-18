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

// Reads what a player attached: the zip from a Report a Bug button, or a loose log file.
//
// MegaMek's zip (BugReportBundle) and MekHQ's (EasyBugReport) share one layout:
//   <game>.sav.gz or <campaign>.cpnx.gz   at the root
//   battle-autosave/...                   the newest battle autosave
//   logs/megamek.log, logs/mekhq.log ...  the live logs, already redacted by the program
//   logs/*.log.gz                         rolled logs
//   logs/gameSummaries/minimap/...        board images
// MekHQ splits a big report into <name>-part1.zip, -part2.zip ...; any part is accepted.

import AdmZip from 'adm-zip';
import { parseSystemInfo } from './systemInfo.js';

/** The logs worth reading, in the order their system information is trusted. */
const LOG_ENTRIES = ['logs/megamek.log', 'logs/mekhq.log', 'logs/megameklab.log'];

/** Refuse to inflate a log bigger than this; a real one is a few MB, a zip bomb is not. */
const MAX_LOG_BYTES = 64 * 1024 * 1024;

/** How many of the newest ERROR entries, across all logs, go into "Relevant log lines" (plus the newest of any log
 * not among them), and how long each may be. */
const MAX_ERROR_ENTRIES = 5;
const MAX_LINES_PER_ENTRY = 25;

/** Log4j's entry header in the suite: "16:32:02,930 ERROR [logger] {thread}". */
const ENTRY_START = /^(\d{2}):(\d{2}):(\d{2}),(\d{3}) (\w+)\s+\[/;

/** The date a program writes when it starts: "    Today: 2026-11-26". */
const TODAY_LINE = /^\s+Today: (\d{4})-(\d{2})-(\d{2})\s*$/;

/** A clock that goes back by more than this between two entries has passed midnight. */
const NEW_DAY_DROP_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @param {Buffer} data the attached file
 * @param {string} fileName its name, used to tell a zip from a loose log
 * @returns {{
 *   kind: 'zip' | 'log',
 *   entries: string[],
 *   programGuess: string | null,
 *   systemInfo: ReturnType<typeof parseSystemInfo>,
 *   errorExcerpt: string,
 * }}
 */
export function readAttachment(data, fileName) {
    if (fileName.toLowerCase().endsWith('.zip')) {
        return readZip(data);
    }

    const text = redactPaths(data.toString('utf8'));
    const systemInfo = parseSystemInfo(text);
    return {
        kind: 'log',
        entries: [fileName],
        programGuess: guessFromSystemInfo(systemInfo),
        systemInfo,
        errorExcerpt: formatErrors(errorEntries(text, fileName, new Date())),
    };
}

function readZip(data) {
    const zip = new AdmZip(data);
    const entries = zip.getEntries().filter((entry) => !entry.isDirectory).map((entry) => entry.entryName);

    let systemInfo = null;
    const errors = [];
    for (const name of LOG_ENTRIES) {
        const entry = zip.getEntry(name);
        if (!entry || entry.header.size === 0 || entry.header.size > MAX_LOG_BYTES) {
            continue;
        }
        const text = entry.getData().toString('utf8');
        systemInfo ??= parseSystemInfo(text);
        // A log with no start-up date is dated back from when it was zipped.
        errors.push(...errorEntries(text, name.slice(name.lastIndexOf('/') + 1), entry.header.time));
    }

    return {
        kind: 'zip',
        entries,
        programGuess: guessFromEntries(entries) ?? guessFromSystemInfo(systemInfo),
        systemInfo,
        // The logs' errors merged in time order, so megamek.log and mekhq.log read as one story.
        errorExcerpt: formatErrors(errors),
    };
}

/**
 * A short description of a zip's contents for the staff post: the saves and live logs by name, everything else
 * counted, e.g. "campaign Wallace's Warriors.cpnx.gz; logs: megamek.log, mekhq.log; +17 older logs".
 *
 * @param {string[]} entries the zip's file paths
 * @returns {string}
 */
export function summarizeEntries(entries) {
    const parts = [];
    const fileName = (entry) => entry.slice(entry.lastIndexOf('/') + 1);
    const lowerCase = (entry) => entry.toLowerCase();

    const campaigns = entries.filter((entry) => !entry.includes('/') && /\.cpnx(\.gz)?$/.test(lowerCase(entry)));
    const games = entries.filter((entry) => !entry.includes('/') && lowerCase(entry).endsWith('.sav.gz'));
    const autosaves = entries.filter((entry) => entry.startsWith('battle-autosave/'));
    const liveLogs = entries.filter((entry) => entry.startsWith('logs/') && lowerCase(entry).endsWith('.log')
        && !entry.includes('gameSummaries/'));
    const reports = entries.filter((entry) => entry.startsWith('logs/') && /\.(html?|tsv)$/.test(lowerCase(entry)));
    const rolledLogs = entries.filter((entry) => lowerCase(entry).endsWith('.log.gz'));
    const images = entries.filter((entry) => entry.includes('gameSummaries/'));
    const known = new Set([...campaigns, ...games, ...autosaves, ...liveLogs, ...reports, ...rolledLogs, ...images]);
    const others = entries.filter((entry) => !known.has(entry));

    campaigns.forEach((entry) => parts.push(`campaign ${entry}`));
    games.forEach((entry) => parts.push(`game save ${entry}`));
    if (autosaves.length) {
        parts.push('battle autosave');
    }
    if (liveLogs.length) {
        parts.push(`logs: ${liveLogs.map(fileName).join(', ')}`);
    }
    reports.forEach((entry) => parts.push(fileName(entry)));
    if (rolledLogs.length) {
        parts.push(`+${rolledLogs.length} older log${rolledLogs.length === 1 ? '' : 's'}`);
    }
    if (images.length) {
        parts.push(`${images.length} board image${images.length === 1 ? '' : 's'}`);
    }
    if (others.length) {
        parts.push(`${others.length} other file${others.length === 1 ? '' : 's'}`);
    }
    return parts.join('; ');
}

/** A campaign at the root means MekHQ's button made the zip; a game save means MegaMek's did. */
function guessFromEntries(entries) {
    const rootFiles = entries.filter((name) => !name.includes('/'));
    if (rootFiles.some((name) => name.toLowerCase().endsWith('.cpnx.gz') || name.toLowerCase().endsWith('.cpnx'))) {
        return 'mekhq';
    }
    if (rootFiles.some((name) => name.toLowerCase().endsWith('.sav.gz'))) {
        return 'megamek';
    }
    return null;
}

function guessFromSystemInfo(systemInfo) {
    if (!systemInfo) {
        return null;
    }
    return { MegaMek: 'megamek', MegaMekLab: 'megameklab', MekHQ: 'mekhq' }[systemInfo.program] ?? null;
}

/**
 * The newest ERROR entries of one log, stack traces included, oldest first.
 *
 * @param {string} text the log
 * @returns {string} the entries, or an empty string when the log has none
 */
export function newestErrors(text) {
    return formatErrors(errorEntries(text, null, null), false);
}

/**
 * Every ERROR and FATAL entry of a log, with repeats folded and each dated. Log lines carry only the time of day, so
 * the date comes from the "Today:" line each start-up writes, counting midnights from there; a log without one is
 * dated back from `end`, when it was last written.
 *
 * @param {string} text the log
 * @param {string | null} source its file name, shown with each entry
 * @param {Date | null} end when the log was last written, for logs with no start-up date; null leaves them undated
 * @returns {{at: number | null, source: string | null, lines: string[], repeats: number}[]}
 */
export function errorEntries(text, source, end) {
    const entries = [];
    let current = null;
    for (const line of text.split(/\r?\n/)) {
        const header = ENTRY_START.exec(line);
        if (header) {
            const [, hours, minutes, seconds, millis, level] = header;
            current = { level, clock: ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000
                + Number(millis), lines: [line], today: null };
            entries.push(current);
        } else if (current && line.trim() !== '') {
            current.lines.push(line);
            const today = TODAY_LINE.exec(line);
            if (today) {
                current.today = Date.UTC(Number(today[1]), Number(today[2]) - 1, Number(today[3]));
            }
        }
    }
    dateEntries(entries, end);

    // The same error often fires many times in a row; it is shown once, with a count.
    const errors = [];
    for (const entry of entries.filter((candidate) => candidate.level === 'ERROR' || candidate.level === 'FATAL')) {
        const withoutTime = entry.lines.join('\n').slice(12);
        const previous = errors.at(-1);
        if (previous && previous.withoutTime === withoutTime) {
            previous.repeats++;
            // Dated by its latest time, which is when it last fired.
            previous.at = entry.at;
        } else {
            errors.push({ at: entry.at, source, lines: entry.lines, withoutTime, repeats: 1 });
        }
    }
    return errors.map(({ at, lines, repeats }) => ({ at, source, lines, repeats }));
}

/**
 * Gives each entry `at`: its time as milliseconds, the player's local clock read as UTC. Days are numbered by
 * counting midnights, then pinned to a calendar date by the nearest "Today:" line, or failing that by `end`.
 */
function dateEntries(entries, end) {
    let day = 0;
    let previousClock = null;
    for (const entry of entries) {
        if (entry.today !== null) {
            previousClock = null;
        } else if (previousClock !== null && entry.clock < previousClock - NEW_DAY_DROP_MS) {
            day++;
        }
        entry.day = day;
        previousClock = entry.clock;
    }

    // Each run of days after a start-up line takes its date; entries before the first one count back from it.
    let anchor = entries.find((entry) => entry.today !== null);
    if (!anchor && end && entries.length) {
        const last = entries.at(-1);
        const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
        const endClock = ((end.getHours() * 60 + end.getMinutes()) * 60 + end.getSeconds()) * 1000;
        // A last entry later in the day than the zip itself was written the day before.
        anchor = { day: last.day, today: last.clock > endClock + 60 * 1000 ? endDay - DAY_MS : endDay };
    }
    for (const entry of entries) {
        if (entry.today !== null) {
            anchor = entry;
        }
        entry.at = anchor ? anchor.today + (entry.day - anchor.day) * DAY_MS + entry.clock : null;
    }
}

/**
 * The newest entries, oldest first. With `labelled`, each is headed by its log and date, as entries from several
 * logs are mixed.
 */
function formatErrors(errors, labelled = true) {
    const ordered = errors
        .map((entry, index) => ({ ...entry, index }))
        // Undated entries keep their order, after dated ones of the same log.
        .sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.index - b.index);
    // The newest overall, plus each other log's newest, so a MekHQ error isn't crowded out by later MegaMek ones.
    const shown = new Set(ordered.slice(-MAX_ERROR_ENTRIES));
    for (const source of new Set(ordered.map((entry) => entry.source))) {
        if (![...shown].some((entry) => entry.source === source)) {
            shown.add(ordered.findLast((entry) => entry.source === source));
        }
    }
    return ordered
        .filter((entry) => shown.has(entry))
        .map((entry) => {
            const lines = entry.lines.slice(0, MAX_LINES_PER_ENTRY);
            if (entry.lines.length > MAX_LINES_PER_ENTRY) {
                lines.push(`    ... ${entry.lines.length - MAX_LINES_PER_ENTRY} more line(s)`);
            }
            if (entry.repeats > 1) {
                lines.push(`    (logged ${entry.repeats} times in a row)`);
            }
            if (labelled && (entry.source || entry.at !== null)) {
                const date = entry.at === null ? '' : new Date(entry.at).toISOString().slice(0, 10);
                lines.unshift(`[${[entry.source, date].filter(Boolean).join(', ')}]`);
            }
            return lines.join('\n');
        })
        .join('\n\n');
}

/**
 * Hides the login name in home-folder paths. The programs' own zips are already redacted by BugReportRedactor;
 * this only covers loose logs a player attaches by hand, so it is deliberately simple.
 *
 * @param {string} text
 * @returns {string}
 */
export function redactPaths(text) {
    return text
        .replace(/([A-Za-z]:[\\/](?:Users|Documents and Settings)[\\/])[^\\/\r\n"']+/gi, '$1<user>')
        .replace(/(\/(?:home|Users)\/)[^/\r\n"']+/g, '$1<user>');
}
