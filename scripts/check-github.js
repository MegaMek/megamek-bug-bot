// Checks the GitHub token can reach every repository the bot writes to, without writing anything:
//   node --env-file=.env scripts/check-github.js

import { Octokit } from '@octokit/rest';

const owner = process.env.GITHUB_OWNER || 'MegaMek';
const attachments = process.env.ATTACHMENTS_REPOSITORY;
const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN, userAgent: 'megamek-bug-bot' });

const { data: user } = await octokit.rest.users.getAuthenticated();
console.log(`Token belongs to ${user.login}`);

for (const repo of ['megamek', 'megameklab', 'mekhq', 'mm-data', 'mekbay', attachments].filter(Boolean)) {
    try {
        const { data } = await octokit.rest.repos.get({ owner, repo });
        const issues = data.has_issues ? 'issues on' : 'ISSUES OFF';
        const push = data.permissions?.push ? 'can write' : 'READ ONLY';
        console.log(`${owner}/${repo}: ${data.private ? 'private' : 'public'}, ${issues}, ${push}`);
    } catch (error) {
        console.log(`${owner}/${repo}: NOT REACHABLE (${error.status} ${error.message})`);
    }
}
