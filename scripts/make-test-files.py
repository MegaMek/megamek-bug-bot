# Copyright (C) 2026 The MegaMek Team. All Rights Reserved.
#
# This file is part of MegaMek Bug Bot.
#
# MegaMek Bug Bot is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License (GPL),
# version 3 or (at your option) any later version,
# as published by the Free Software Foundation.
#
# MegaMek Bug Bot is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty
# of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
# See the GNU General Public License for more details.
#
# A copy of the GPL should have been included with this project;
# if not, see <https://www.gnu.org/licenses/>.
#
# NOTICE: The MegaMek organization is a non-profit group of volunteers
# creating free software for the BattleTech community.
#
# MechWarrior, BattleMech, `Mech and AeroTech are registered trademarks
# of The Topps Company, Inc. All Rights Reserved.
#
# Catalyst Game Labs and the Catalyst Game Labs logo are trademarks of
# InMediaRes Productions, LLC.
#
# MechWarrior Copyright Microsoft Corporation. MegaMek was created under
# Microsoft's "Game Content Usage Rules"
# <https://www.xbox.com/en-US/developers/rules> and it is not endorsed by or
# affiliated with Microsoft.

"""Makes fake files for trying /bug in Discord: python scripts/make-test-files.py

Everything goes in test-files/. None of it is real player data: the hardware, saves and units are invented.
"""

import gzip
import io
import os
import random
import zipfile

from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), '..', 'test-files')
os.makedirs(OUT, exist_ok=True)


def font(size):
    for name in ('arialbd.ttf', 'arial.ttf', 'DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def system_block(program, version, origin, starting=True):
    return (f"{'Starting ' if starting else ''}{program} v{version}\n"
            "    Build Date: 2026-12-01T09:00:00\n"
            "    Today: 2026-12-07\n"
            f"    Origin Project: {origin}\n"
            "    Java Vendor: Eclipse Adoptium\n"
            "    Java Version: 21.0.11\n"
            "    Platform: Windows 11 10.0 (amd64)\n"
            "    System Locale: en_US\n"
            f"    Total memory available to {program}: 4 GB\n"
            "    CPU: Test CPU 9000 (8 cores, 16 threads, 3.60 GHz)\n"
            "    GPU: Test Graphics 500 (8 GB VRAM, driver 1.2.3)\n"
            "    System RAM: 16 GB (6 GB free)\n"
            "    MM Code Revision: 1111111111aaaaaaaaaabbbbbbbbbbcccccccccc\n"
            "    MML Code Revision: Unknown\n"
            "    MHQ Code Revision: 2222222222ddddddddddeeeeeeeeeeffffffffff\n\n")


def entry(time, level, logger, thread, where, message, trace=''):
    return f"{time} {level:<5} [{logger}] {{{thread}}}\n{where} - {message}\n{trace}\n"


MEGAMEK_LOG = (
    entry('19:02:11,104', 'INFO', 'megamek.MegaMek', 'main', 'megamek.MegaMek.initializeLogging(MegaMek.java:199)',
          system_block('MegaMek', '0.51.03', 'MegaMek'))
    + entry('19:15:40,551', 'ERROR', 'megamek.server.totalWarfare.TWGameManager', 'Game Thread',
            'megamek.server.totalWarfare.TWGameManager.applyDamage(TWGameManager.java:4210)',
            'Damage to a destroyed location',
            'java.lang.IllegalStateException: location 7 is destroyed\n'
            '\tat megamek.server.totalWarfare.TWGameManager.applyDamage(TWGameManager.java:4210)\n'
            '\tat megamek.server.totalWarfare.TWGameManager.resolveAttack(TWGameManager.java:3001)\n')
    + ''.join(entry(f'19:16:0{i},200', 'ERROR', 'megamek.client.ui.swing.boardview.BoardView', 'AWT-EventQueue-0',
                    'megamek.client.ui.swing.boardview.BoardView.drawSprite(BoardView.java:1877)',
                    'Sprite for Atlas AS7-D is null') for i in range(4))
    + entry('19:17:30,010', 'INFO', 'megamek.common.util.BugReportBundle', 'SwingWorker-pool-1-thread-1',
            'megamek.common.util.BugReportBundle.writeTo(BugReportBundle.java:265)',
            '[BugReport] Packaging a bug report. System information now:\n'
            + system_block('MegaMek', '0.51.03', 'MegaMek', starting=False)))

MEKHQ_LOG = (
    entry('20:01:05,300', 'INFO', 'mekhq.MekHQ', 'main', 'mekhq.MekHQ.initializeLogging(MekHQ.java:180)',
          system_block('MekHQ', '0.51.03', 'MekHQ'))
    + entry('20:20:44,812', 'ERROR', 'mekhq.campaign.finances.Finances', 'AWT-EventQueue-0',
            'mekhq.campaign.finances.Finances.newDay(Finances.java:402)',
            'Monthly salaries were paid twice on 3025-02-01',
            'java.lang.IllegalStateException: salary transaction already exists\n'
            '\tat mekhq.campaign.finances.Finances.newDay(Finances.java:402)\n')
    + entry('20:21:02,118', 'ERROR', 'mekhq.campaign.parts.equipment.AmmoBin', 'AWT-EventQueue-0',
            'mekhq.campaign.parts.equipment.AmmoBin.loadBin(AmmoBin.java:321)',
            'Unable to reset fired state for mounted [Ammo] AC/20 Ammo { Shots: 5, Missing }'))

MEGAMEKLAB_LOG = (
    entry('21:00:00,001', 'INFO', 'megameklab.MegaMekLab', 'main',
          'megameklab.MegaMekLab.initializeLogging(MegaMekLab.java:120)',
          system_block('MegaMekLab', '0.51.03', 'MegaMekLab'))
    + entry('21:04:12,777', 'ERROR', 'megameklab.printing.PrintMek', 'AWT-EventQueue-0',
            'megameklab.printing.PrintMek.drawArmor(PrintMek.java:512)',
            'Armor pips overflow the right torso box',
            'java.lang.ArrayIndexOutOfBoundsException: Index 31 out of bounds for length 30\n'
            '\tat megameklab.printing.PrintMek.drawArmor(PrintMek.java:512)\n'))

FAKE_MTF = """Version:1.0
Marauder
MAD-3R

Config:Biped
techbase:Inner Sphere
era:2819
source:TEST FILE - not a real record
rules level:2

mass:75
engine:300 Fusion Engine
structure:IS Standard
myomer:Standard
heat sinks:16 Single
walk mp:4
jump mp:0

armor:Standard(Inner Sphere)
LA armor:20
RA armor:20
LT armor:20
RT armor:20
CT armor:30
HD armor:9
LL armor:20
RL armor:20
RTL armor:7
RTR armor:7
RTC armor:15

Weapons:5
Medium Laser, Left Arm
Medium Laser, Right Arm
PPC, Left Arm
PPC, Right Arm
Autocannon/5, Right Torso
"""


def gz(text):
    return gzip.compress(text.encode())


def make_zip(name, files):
    with zipfile.ZipFile(os.path.join(OUT, name), 'w', zipfile.ZIP_DEFLATED) as z:
        for path, data in files.items():
            z.writestr(path, data)


# What MegaMek's and MekHQ's Help > Report a Bug would save, with invented contents.
make_zip('MegaMek-bug-report-part1.zip', {
    'Test_Game_20261207.sav.gz': gz('<game>fake save for testing</game>'),
    'logs/megamek.log': MEGAMEK_LOG,
    'logs/gamelog.html': '<html><body>Round 3: Atlas AS7-D fires AC/20 at Locust LCT-1V. Hit.</body></html>',
})
make_zip('MekHQ-bug-report-part1.zip', {
    'Test Mercs30250201.cpnx.gz': gz('<campaign>fake campaign for testing</campaign>'),
    'logs/mekhq.log': MEKHQ_LOG,
    'logs/megamek.log': MEGAMEK_LOG,
})

with open(os.path.join(OUT, 'megameklab.log'), 'w', newline='\n') as f:
    f.write(MEGAMEKLAB_LOG)
with open(os.path.join(OUT, 'MegaMekLab-Copy-System-Data.txt'), 'w', newline='\n') as f:
    f.write(system_block('MegaMekLab', '0.51.03', 'MegaMekLab'))
with open(os.path.join(OUT, 'Marauder MAD-3R.mtf'), 'w', newline='\n') as f:
    f.write(FAKE_MTF)


def screenshot(name, title, rows, highlight):
    image = Image.new('RGB', (900, 520), (236, 236, 236))
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, 900, 56), fill=(40, 48, 64))
    draw.text((20, 14), title, font=font(24), fill='white')
    for i, (label, value) in enumerate(rows):
        y = 90 + i * 38
        if i == highlight:
            draw.rectangle((14, y - 6, 886, y + 30), outline=(210, 30, 30), width=4)
        draw.text((30, y), label, font=font(20), fill=(30, 30, 30))
        draw.text((520, y), value, font=font(20), fill=(30, 30, 30))
    draw.text((30, 480), 'TEST IMAGE - made for bug bot testing', font=font(16), fill=(150, 150, 150))
    image.save(os.path.join(OUT, name))


screenshot('Marauder-armor-screenshot.png', 'Unit Viewer - Marauder MAD-3R (TEST)',
           [('Tonnage', '75'), ('Head armor', '9'), ('Center torso armor', '30 / 15'),
            ('Left torso armor', '20 / 7'), ('Right torso armor', '20 / 7'),
            ('Left / right arm armor', '20 / 20'), ('Left / right leg armor', '20 / 20'),
            ('Total armor', '230 (should be 240)'), ('Heat sinks', '16')], 7)
screenshot('MekBay-search-screenshot.png', 'MekBay - Search results (TEST)',
           [('Search', 'Marauder'), ('Results', '0 units found'), ('Expected', 'Marauder MAD-3R and variants'),
            ('Filter', 'Era: Star League'), ('Sort', 'Name A-Z')], 1)

# A "photo of the book page": clearly marked as invented, slightly tilted like a phone photo.
page = Image.new('RGB', (1000, 1300), (248, 244, 232))
draw = ImageDraw.Draw(page)
draw.text((80, 70), 'TECHNICAL READOUT: TEST EDITION', font=font(40), fill=(20, 20, 20))
draw.text((80, 130), 'Page 142  -  invented page for bug bot testing', font=font(24), fill=(90, 90, 90))
draw.text((80, 220), 'MARAUDER  MAD-3R', font=font(48), fill=(20, 20, 20))
for i, (label, value) in enumerate([('Tonnage', '75'), ('Armor Factor', '240'), ('Head', '9'),
                                    ('Center Torso', '32 / 16'), ('L/R Torso', '22 / 8'),
                                    ('L/R Arm', '20'), ('L/R Leg', '20'), ('Heat Sinks', '16')]):
    draw.text((100, 330 + i * 70), label, font=font(32), fill=(20, 20, 20))
    draw.text((620, 330 + i * 70), value, font=font(32), fill=(20, 20, 20))
draw.text((80, 1200), 'NOT A REAL BOOK', font=font(28), fill=(170, 40, 40))
photo = page.rotate(2.5, expand=True, fillcolor=(70, 60, 50)).resize((800, 1060))
photo.save(os.path.join(OUT, 'TRO-page-142-photo.jpg'), quality=85)

# Files the bot should turn away or cope with.
with open(os.path.join(OUT, 'wrong-type.docx'), 'wb') as f:
    f.write(b'PK\x03\x04 not a real Word file')
with open(os.path.join(OUT, 'broken.zip'), 'wb') as f:
    f.write(b'This is not really a zip file.')
with zipfile.ZipFile(os.path.join(OUT, 'too-big-26MB.zip'), 'w', zipfile.ZIP_STORED) as z:
    z.writestr('noise.bin', random.Random(1).randbytes(26 * 1024 * 1024))

print('Made:', *sorted(os.listdir(OUT)), sep='\n  ')
