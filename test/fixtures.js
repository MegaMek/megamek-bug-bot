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

// A real start-up header, copied from a MekHQ log (logs/unified_log.log, 2026-11-26), plus an invented error.

export const STARTUP_LOG = `16:32:02,924 INFO  [megamek.common.util.HardwareDescription] {main}
megamek.common.util.HardwareDescription.readHardware(HardwareDescription.java:143) - [Hardware] Read 4 hardware line(s) in 289 ms

16:32:02,930 INFO  [megamek.MegaMek] {main}
megamek.MegaMek.initializeLogging(MegaMek.java:199) - Starting MegaMek v0.51.02
    Build Date: 2026-11-26T16:31:54.374988700
    Today: 2026-11-26
    Origin Project: MekHQ
    Java Vendor: Eclipse Adoptium
    Java Version: 21.0.11
    Platform: Windows 11 10.0 (amd64)
    System Locale: en_US
    Total memory available to MegaMek: 4 GB
    CPU: 13th Gen Intel(R) Core(TM) i9-13900HX (24 cores, 32 threads, 2.42 GHz)
    GPU: Intel(R) UHD Graphics (128 MB VRAM, driver 31.0.101.5187)
    GPU: NVIDIA GeForce RTX 4090 Laptop GPU (16 GB VRAM, driver 32.0.15.9597)
    System RAM: 32 GB (3 GB free)
    MM Code Revision: Unknown
    MML Code Revision: Unknown
    MHQ Code Revision: e369d9dd4b5b07c438a2066af3f85620aa613d90


16:32:02,934 INFO  [megamek.client.ui.util.FontHandler] {main}
megamek.client.ui.util.FontHandler.initializeFonts(FontHandler.java:230) - Loading fonts from data/fonts/
`;

/** What BugReportBundle writes just before zipping: the same block without "Starting ", with newer values. */
export const PACKAGING_LOG = `
17:05:11,002 ERROR [megamek.server.totalWarfare.TWGameManager] {Game Thread}
megamek.server.totalWarfare.TWGameManager.applyDamage(TWGameManager.java:4210) - Damage to a destroyed location
java.lang.IllegalStateException: location 7 is destroyed
\tat megamek.server.totalWarfare.TWGameManager.applyDamage(TWGameManager.java:4210)
\tat megamek.server.totalWarfare.TWGameManager.resolveAttack(TWGameManager.java:3001)

17:06:40,118 INFO  [megamek.common.util.BugReportBundle] {SwingWorker-pool-1-thread-1}
megamek.common.util.BugReportBundle.writeTo(BugReportBundle.java:265) - [BugReport] Packaging a bug report. System information now:
MegaMek v0.51.03
    Build Date: 2026-12-01T09:00:00
    Today: 2026-12-06
    Origin Project: MegaMek
    Java Vendor: Eclipse Adoptium
    Java Version: 21.0.11
    Platform: Windows 11 10.0 (amd64)
    System Locale: en_US
    Total memory available to MegaMek: 4 GB
    CPU: 13th Gen Intel(R) Core(TM) i9-13900HX (24 cores, 32 threads, 2.42 GHz)
    GPU: NVIDIA GeForce RTX 4090 Laptop GPU (16 GB VRAM, driver 32.0.15.9597)
    System RAM: 32 GB (9 GB free)
    MM Code Revision: a10577ef62d6c2f0e1b0aa77d1f2b3c4d5e6f708
    MML Code Revision: Unknown
    MHQ Code Revision: Unknown

`;
