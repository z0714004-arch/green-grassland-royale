import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { WINDOWS } from './windows.mjs';

const repoRoot = process.cwd();
const worktreesDir = path.join(repoRoot, '.worktrees');
const rootNodeModules = path.join(repoRoot, 'node_modules');

fs.mkdirSync(worktreesDir, { recursive: true });

function git(cmd) {
  return execSync(cmd, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function branchExists(branch) {
  try {
    git(`git rev-parse --verify "${branch}"`);
    return true;
  } catch {
    return false;
  }
}

for (const w of WINDOWS) {
  const dirName = `${w.id}-${w.slug}`;
  const wtPath = path.join(worktreesDir, dirName);

  if (fs.existsSync(wtPath)) {
    console.log(`[SKIP] Worktree already exists: .worktrees/${dirName}`);
  } else {
    if (branchExists(w.branch)) {
      git(`git worktree add "${wtPath}" "${w.branch}"`);
    } else if (branchExists(`origin/${w.branch}`)) {
      git(`git worktree add -b "${w.branch}" "${wtPath}" "origin/${w.branch}"`);
    } else {
      git(`git worktree add -b "${w.branch}" "${wtPath}" main`);
    }
    console.log(`[OK] Created worktree .worktrees/${dirName} -> ${w.branch}`);
  }

  // Link root node_modules into each worktree so every Codex window can run tests/builds immediately
  const wtNodeModules = path.join(wtPath, 'node_modules');
  if (fs.existsSync(rootNodeModules) && !fs.existsSync(wtNodeModules)) {
    const linkType = process.platform === 'win32' ? 'junction' : 'dir';
    fs.symlinkSync(rootNodeModules, wtNodeModules, linkType);
    console.log(`     Linked node_modules (${linkType})`);
  }
}

console.log('\nAll 10 isolated Codex worktrees are ready under .worktrees/!');
console.log('Open 10 Codex windows pointed at .worktrees/w01-* .. .worktrees/w10-*');
console.log('and paste the matching prompt from tasks/LAUNCH_PROMPTS.md.');
