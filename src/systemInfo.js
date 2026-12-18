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

// Reads the system-information block MegaMek, MegaMekLab and MekHQ write into their logs.
//
// The block comes from MegaMek.getUnderlyingInformation(). It is written at start-up ("Starting MegaMek v0.51.02")
// and again, without "Starting ", just before the Report a Bug button packages the logs. The Copy System Data button
// puts the same block on the clipboard, so a pasted block parses the same way.
//
//     Starting MegaMek v0.51.02
//         Build Date: 2026-11-26T16:31:54.374988700
//         Origin Project: MekHQ
//         Java Vendor: Eclipse Adoptium
//         Java Version: 21.0.11
//         Platform: Windows 11 10.0 (amd64)
//         System Locale: en_US
//         Total memory available to MegaMek: 4 GB
//         CPU: 13th Gen Intel(R) Core(TM) i9-13900HX (24 cores, 32 threads, 2.42 GHz)
//         GPU: NVIDIA GeForce RTX 4090 Laptop GPU (16 GB VRAM, driver 32.0.15.9597)
//         System RAM: 32 GB (3 GB free)
//         MM Code Revision: Unknown
//         MML Code Revision: Unknown
//         MHQ Code Revision: e369d9dd4b5b07c438a2066af3f85620aa613d90

const BLOCK = /(?:Starting )?(MegaMek|MegaMekLab|MekHQ) v(\S+)[ \t]*\r?\n((?:[ \t]+\S[^\r\n]*\r?\n?)+)/g;

/** Same length IssueReportUrl uses: enough to find the commit, short enough to read. */
const SHORT_REVISION_LENGTH = 10;

/**
 * Finds the newest system-information block in some text.
 *
 * @param {string} text a log file or a pasted Copy System Data block
 * @returns {null | {
 *   program: string, version: string, operatingSystem: string, java: string, processor: string,
 *   graphicsCards: string[], systemMemory: string, javaMaxMemory: string, locale: string, build: string,
 *   originProject: string
 * }} the fields the issue form asks for, or null when there is no block
 */
export function parseSystemInfo(text) {
    if (!text) {
        return null;
    }

    let lastMatch = null;
    for (const match of text.matchAll(BLOCK)) {
        lastMatch = match;
    }
    if (!lastMatch) {
        return null;
    }

    const [, program, version, body] = lastMatch;
    const values = new Map();
    const graphicsCards = [];
    for (const rawLine of body.split(/\r?\n/)) {
        const line = rawLine.trim();
        const colon = line.indexOf(': ');
        if (colon < 0) {
            continue;
        }
        const key = line.slice(0, colon);
        const value = line.slice(colon + 2).trim();
        if (key === 'GPU') {
            graphicsCards.push(value);
        } else if (key.startsWith('Total memory available to')) {
            values.set('Total memory', value);
        } else {
            values.set(key, value);
        }
    }

    const javaVendor = values.get('Java Vendor') ?? '';
    const javaVersion = values.get('Java Version') ?? '';

    return {
        program,
        version,
        operatingSystem: values.get('Platform') ?? '',
        java: `${javaVendor} ${javaVersion}`.trim(),
        processor: values.get('CPU') ?? '',
        graphicsCards,
        systemMemory: values.get('System RAM') ?? '',
        javaMaxMemory: values.get('Total memory') ?? '',
        locale: values.get('System Locale') ?? '',
        build: describeBuild(values.get('Build Date'), values.get('MM Code Revision'),
            values.get('MML Code Revision'), values.get('MHQ Code Revision')),
        originProject: values.get('Origin Project') ?? '',
    };
}

/** Mirrors IssueReportUrl.describeBuild: "2026-11-20 | MM a1b2c3d4e5, MML Unknown, MHQ Unknown". */
function describeBuild(buildDate, megaMek, megaMekLab, mekHq) {
    const date = (!buildDate || buildDate === 'N/A') ? 'N/A' : buildDate.slice(0, 10);
    return `${date} | MM ${shortRevision(megaMek)}, MML ${shortRevision(megaMekLab)}, MHQ ${shortRevision(mekHq)}`;
}

function shortRevision(revision) {
    const trimmed = (revision ?? 'Unknown').trim();
    return /^[0-9a-f]{10,}$/i.test(trimmed) ? trimmed.slice(0, SHORT_REVISION_LENGTH) : trimmed;
}
