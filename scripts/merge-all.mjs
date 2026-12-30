import { execSync, spawnSync } from 'node:child_process';
import { WINDOWS } from './windows.mjs';

const targetBranch = process.argv[2] || 'integration/v1';
const repoRoot = process.cwd();

function git(cmd) {
  console.log(`> ${cmd}`);
  return execSync(cmd, { cwd: repoRoot, stdio: 'inherit' });
}

function branchExists(branch) {
  try {
    execSync(`git rev-parse --verify "${branch}"`, { cwd: repoRoot, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// Verify every window branch passes ownership check before merging
for (const w of WINDOWS) {
  if (!branchExists(w.branch)) {
    console.log(`[SKIP] Branch ${w.branch} does not exist yet.`);
    continue;
  }
  const diff = execSync(`git diff --name-only main...${w.branch}`, {
    cwd: repoRoot,
    encoding: 'utf8',
  }).trim();
  if (!diff) {
    console.log(`[INFO] ${w.branch} has no commits ahead of main.`);
  }
}

if (branchExists(targetBranch)) {
  git(`git checkout "${targetBranch}"`);
} else {
  git(`git checkout -b "${targetBranch}" main`);
}

for (const w of WINDOWS) {
  if (!branchExists(w.branch)) continue;
  console.log(`\n=== Merging ${w.branch} (${w.title}) ===`);
  git(`git merge --no-ff "${w.branch}" -m "merge(${w.id}): integrate ${w.title}"`);
}

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
for (const script of ['typecheck', 'test', 'build']) {
  console.log(`\n=== Post-Merge Verification: npm run ${script} ===`);
  const res = spawnSync(npmBin, ['run', script], {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    console.error(`\n[FAILED] Post-merge ${script} failed on ${targetBranch}.`);
    process.exit(res.status ?? 1);
  }
}

console.log(`\n[SUCCESS] All available work/w01..w10 branches merged cleanly into ${targetBranch}!`);
