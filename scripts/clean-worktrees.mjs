import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { WINDOWS } from './windows.mjs';

const repoRoot = process.cwd();
for (const w of WINDOWS) {
  const wtPath = path.join(repoRoot, '.worktrees', `${w.id}-${w.slug}`);
  if (!fs.existsSync(wtPath)) continue;
  const nm = path.join(wtPath, 'node_modules');
  if (fs.existsSync(nm)) {
    fs.rmSync(nm, { recursive: true, force: true });
  }
  execSync(`git worktree remove --force "${wtPath}"`, { cwd: repoRoot, stdio: 'inherit' });
}
execSync('git worktree prune', { cwd: repoRoot, stdio: 'inherit' });
console.log('[OK] Cleaned all .worktrees/ directories.');
