// Checks the token may create issues in a repository, without creating one: it sends an issue with no title,
// which GitHub refuses either way. 422 (title missing) means the token has access; 403 or 404 means it has not.
//   node --env-file=.env scripts/check-issue-access.js mm-data

import { Octokit } from '@octokit/rest';

const owner = process.env.GITHUB_OWNER || 'MegaMek';
const repo = process.argv[2];
if (!repo) {
    console.error('Usage: node --env-file=.env scripts/check-issue-access.js <repository>');
    process.exit(1);
}

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN, userAgent: 'megamek-bug-bot', log: { warn() {} } });
try {
    await octokit.request('POST /repos/{owner}/{repo}/issues', { owner, repo, title: '' });
    console.log(`${owner}/${repo}: unexpected success - check for a blank issue`);
} catch (error) {
    const verdict = error.status === 422 ? 'CAN file issues' : `CANNOT file issues (${error.status} ${error.message})`;
    console.log(`${owner}/${repo}: ${verdict}`);
}
