import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { WINDOWS } from './windows.mjs';

const repoRoot = process.cwd();

function tryGit(cmd, cwd = repoRoot) {
  try {
    return execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    return null;
  }
}

console.log('Window | Branch                       | Commits vs main | Dirty | Latest Commit');
console.log('-------+------------------------------+-----------------+-------+---------------------------');

for (const w of WINDOWS) {
  const wtPath = path.join(repoRoot, '.worktrees', `${w.id}-${w.slug}`);
  const ahead = tryGit(`git rev-list --count main..${w.branch}`) ?? 'n/a';
  const latest = tryGit(`git log -1 --format="%h %s" ${w.branch}`) ?? '(not created)';
  const dirty = fs.existsSync(wtPath)
    ? ((tryGit('git status --porcelain', wtPath) || '').length > 0 ? 'YES' : 'no')
    : 'no-wt';

  console.log(
    `${w.id.padEnd(6)} | ${w.branch.padEnd(28)} | ${String(ahead).padEnd(15)} | ${dirty.padEnd(5)} | ${latest}`,
  );
}
