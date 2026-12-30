# MegaMek bug bot (prototype)

A Discord bot that turns a player's bug report into a GitHub issue on the MegaMek, MegaMekLab or MekHQ tracker.
A staff member approves each report before it is filed.

## What the player does

1. In MegaMek or MekHQ, click **Report a Bug** and save the zip. MegaMekLab has no zip yet; use
   **Copy System Data** instead.
2. In Discord, run `/bug`, click its **file** option and attach the zip (or a `.log`). The bot works out the
   program from the zip or the pasted system data; staff can change it on the review post.
3. Fill in the form: a title, what went wrong, what they expected, and the steps to reproduce. With no zip, paste
   the copied system data into the last box.
4. The bot replies privately with the version and OS it found. If staff reject the report, the player gets the
   reason by direct message; a filed report sends no message.

## Enhancement requests: /rfe

`/rfe` asks which program the idea is for (MegaMek, MegaMekLab, MekHQ, MekBay or the MegaMek Launcher; `/rfe program:MekHQ` skips the
question), then opens the suite's "Request an Enhancement" questions: a title, what kind of request (new feature,
improvement, missing official rule, errata), what they would like to see, why it is worth doing, and up to five
reference files. `github:` works as for `/bug`. The team reviews it in the same channel with the same buttons, and an
approved request files with `RFE_LABELS` and `RFE_TYPE` (default "(RFE) Enhancement" and Feature, as the GitHub form
does). The issue's version reads "Not given (requested through Discord)".

## What the bot fills in by itself

From the zip, the same fields the Report a Bug dialog's MegaMek, MegaMekLab and MekHQ buttons fill:

| Issue field | Where it comes from |
|---|---|
| MegaMek Suite Version, Operating System, Java Version | the newest system block in `logs/megamek.log` (or `mekhq.log`, `megameklab.log`) |
| CPU, Graphics card(s), System memory | the `CPU:`, `GPU:` and `System RAM:` lines of that block (0.51.02 and later) |
| Java max memory, Locale, Build | the same block |
| Relevant log lines | the three newest `ERROR` entries in those logs, with stack traces, repeats folded |
| Attach your files | a link to the zip, stored as a release asset (GitHub's API cannot attach files to an issue) |
| Repository | a `.cpnx.gz` campaign in the zip means MekHQ; a `.sav.gz` game means MegaMek |

The programs already redact the zip (home folder, login name, computer name, IP addresses). Loose logs a
player attaches by hand get a simpler redaction of home-folder paths in the excerpt.

## What staff see

A post in the staff channel with the report, the version found, the files in the zip, up to five possibly
duplicate issues, a repository picker and **Approve and file** / **Reject** buttons. The full issue text is
attached as `draft-<id>.md` so it can be read before approving. **Reject** asks for a reason and sends it to the player.

Only members holding a role in `TEAM_ROLE_IDS` can change the repository, approve or reject; anyone else gets
"Only the MegaMek team can do that." On the MegaMek server these are Developer (commit rights on GitHub), Engineer
(outside contributors without commit rights) and Administrator (expert players). Developer (Emeritus) and
Developer (MekWars) are left out. `npm run list-server` prints the server's role and channel ids.

## The report history and the dashboard

The bot writes every attempt to `data/history.jsonl`: forms opened, files refused, reports sent, and who filed or
rejected each one, with the reason. It holds players' Discord names and ids.

`scripts/reports.js` lists the attempts, shows a waiting report in full, and approves or rejects one, for the Hammers
Forge dashboard. Approving there does exactly what the Discord button does, and the buttons on Discord keep working.
Whoever acts first wins, and the other is told so. The running bot does the work, so nothing happens while it is down.
Anyone who can run commands as the bot's user can approve; `TEAM_ROLE_IDS` guards only Discord.

## Daily reminder

At `REMINDER_TIME` (11:00 on the bot's computer by default: 07:00 Hawaii, 09:00 Washington, 18:00 Italy and Poland in winter) the bot posts in the review channel when reports are
waiting: how many, each linked to its review post, with how long it has waited, pinging `REMINDER_ROLE_IDS`
(Developer). Nothing is posted on a day with nothing waiting. A role can only be pinged if it is set as mentionable
in Server Settings > Roles; Engineer isn't.

## The channels

- **#bug-reports** (`STAFF_CHANNEL_ID`), public: players report here, and the review posts go here too (decided
  2026-12-18; players can see them, but only the team's buttons work). Players cannot send messages in it, and
  Discord then hides the box slash commands are typed in, so a pinned post with **Report a bug** and **Suggest a
  feature** buttons starts the same menus as `/bug` and `/rfe`. The panel is sticky: whenever anything is posted in
  the channel, the bot deletes its old panel and posts it again at the bottom, so review posts never bury it. It
  also does this when it starts, so there is nothing to post or pin by hand. `scripts/post-panel.js` can still post
  or `--edit` one over the REST API.
- In Server Settings > Integrations > MegaMek Bug Bot, `/bug` and `/rfe` allow @everyone, in #bug-reports only.

## Running it

Needs Node 20 or later.

```powershell
npm install
npm test                 # parser and issue-builder tests, no tokens needed
npm run check            # validates the Discord forms and tries a duplicate search, no tokens needed
npm run preview -- "path\to\MegaMek-BugReport.zip"   # prints the issue the bot would file
```

To run the bot:

1. Create an application and bot at https://discord.com/developers/applications. Invite it with the
   `bot` and `applications.commands` scopes and the Send Messages, Embed Links and Attach Files permissions.
2. Copy `.env.example` to `.env` and fill in the Discord settings. Leave `DRY_RUN=true`.
3. `npm run register` once, then `npm start`.

### Testing on the live MegaMek server

1. Invite the bot with no server-wide permissions (`permissions=0` in the invite link). In the private test
   channel's **Permissions**, add the bot and allow View Channel, Send Messages, Embed Links, Attach Files and Read
   Message History. The bot then sees only that channel.
2. In `.env`, set `ALLOWED_CHANNEL_IDS` to that channel, `STAFF_CHANNEL_ID` to it (or a second private channel),
   and `TEAM_ROLE_IDS` to the roles allowed to approve. Leave
   `COMMAND_VISIBLE_TO=administrators` and `DRY_RUN=true`.
3. `npm run register`. Only members with the Administrator permission see `/bug`. To let other testers try it,
   go to **Server Settings → Integrations → the bot → /bug** and add their role.
4. To widen it later: `COMMAND_VISIBLE_TO=moderators` or `everyone`, `npm run register` again, and empty or widen
   `ALLOWED_CHANNEL_IDS`.

In a dry run, **Approve** posts the finished issue as a file and writes nothing to GitHub. To rehearse for real,
fork `megamek`, `megameklab` and `mekhq` to your own account, create an attachments repository there, set
`GITHUB_OWNER` to your account and `DRY_RUN=false`.

## Running it on Windows

`scripts/run-bot.cmd` runs the bot and starts it again two minutes after it stops, logging to
`logs/bot-YYYY-MM-DD.log`. The two minutes keep a bot that cannot log in under Discord's 1,000 log-ins a day.

The bot also watches its own connection: if Discord has not been reachable for 10 minutes, or the first log-in has
not finished after 10 minutes, it quits with a `watchdog:` line in the log, and the loop starts a fresh one.

Task Scheduler (task **MegaMek Bug Bot**) starts it at boot, when you log in, and every 15 minutes, whether or not
anyone is signed in. So a Windows Update restart, a sign-out or an ended task brings it back within 15 minutes. If a
bot is already running, `run-bot.cmd` quits at once, so these starts never make a second copy. To set that up, put
`.env` in the bot folder and run this from an **admin** PowerShell (a task that runs at boot needs it):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-task.ps1
```

It installs the packages from `package-lock.json`, registers the task for that folder, starts the bot and waits until
it has logged in. To update, run `git pull` and then the same command. `-Uninstall` stops the bot and removes the
task. Only one PC may run the bot: two copies would share one token, so uninstall it on the old PC when you move it,
and never test the installer on a second PC while the bot runs. Do not also run `npm start` while the task runs.

The PC must stay on and awake: set it never to sleep while plugged in.

## Before it goes live

- **MegaMek's permission.** Filing to `MegaMek/*` needs a GitHub App or bot-account token with Issues: write,
  granted by the maintainers, plus a repository for attachments. Issues will show the bot as their author; the
  footer names the Discord reporter and approver.
- **Discord's upload limit.** The MegaMek server is at boost level 3, so everyone there can upload 100 MB; a 20 MB
  zip went through the form on 2026-12-17. The bot's own cap is `MAX_ATTACHMENT_MB` (25), matching the programs'
  zip cap. If the server ever drops below boost level 2, the limit falls back to 10 MB for free accounts.
- **Prototype limits.** Drafts and their zips are kept in `data/drafts` until approved or rejected. A `/bug`
  whose form is left open for over 30 minutes, or across a bot restart, forgets its attachment and asks the
  player to run it again.

## Moving to the MegaMek repositories (checked 2026-12-15, not done yet)

- All six trackers (with mm-launcher, added 2026-12-17) exist under MegaMek and are public with issues on: megamek, megameklab, mekhq, mm-data, mekbay.
- Their issue forms set the issue **type Bug and no labels** (mekbay has no issue forms). Match them with
  `ISSUE_TYPE=Bug` and `ISSUE_LABELS=` left empty, or labels like "Needs Investigation" if the team wants them.
- The org has the issue types Task, Bug and Feature.
- Use a bot GitHub account, not a person's token: add it to the org with Triage on the five repos (enough for
  issues, types and labels, not for pushing code) and Write on the attachments repository. Its fine-grained token:
  resource owner MegaMek, those six repositories, Issues read/write, Contents read/write, Metadata read.
- Create `MegaMek/bug-report-files` for the stored files; public, so issue links work for everyone, like files
  attached through GitHub's own issue form.
- Then set `GITHUB_OWNER=MegaMek`, `ATTACHMENTS_REPOSITORY=bug-report-files`, the new `GITHUB_TOKEN`, run
  `node scripts/check-github.js` and `node scripts/check-issue-access.js`, and reset the Discord token.

## Licence

Copyright (C) 2026 The MegaMek Team. All Rights Reserved.

Licensed under the GNU General Public License (GPL), version 3 or (at your option) any later version, like the code of
MegaMek, MegaMekLab and MekHQ. See [LICENSE](LICENSE) for the details and the intellectual property notices, and
[LICENSE.code](LICENSE.code) for the full license text.
