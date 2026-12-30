import { execSync } from 'node:child_process';
import { getWindowSpec, isAllowedPathForWindow } from './windows.mjs';

const windowId = process.argv[2];
if (!windowId) {
  console.error('Usage: node scripts/check-ownership.mjs <w01..w10> [baseRef]');
  process.exit(1);
}

const baseRef = process.argv[3] || 'main';
const spec = getWindowSpec(windowId);

function runGit(cmd) {
  return execSync(cmd, { encoding: 'utf8' }).trim();
}

const changedSet = new Set();
try {
  const committed = runGit(`git diff --name-only ${baseRef}...HEAD`);
  for (const line of committed.split(/\r?\n/)) {
    if (line.trim()) changedSet.add(line.trim());
  }
} catch {
  // Fallback if baseRef does not exist yet in shallow clone
}

const working = runGit('git status --porcelain');
for (const line of working.split(/\r?\n/)) {
  if (!line.trim()) continue;
  const filePart = line.slice(3).trim();
  const clean = filePart.includes(' -> ') ? filePart.split(' -> ').pop().trim() : filePart;
  if (clean) changedSet.add(clean);
}

const violations = [];
for (const file of changedSet) {
  if (!isAllowedPathForWindow(file, spec)) {
    violations.push(file);
  }
}

if (violations.length > 0) {
  console.error(`\n[OWNERSHIP VIOLATION] Window ${spec.id} (${spec.slug}) touched forbidden files:`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  console.error(`\nAllowed paths ONLY:`);
  console.error(`  - src/modules/${spec.id}-${spec.slug}/**`);
  console.error(`  - tests/${spec.id}-${spec.slug}/**`);
  console.error(`  - docs/reports/${spec.id}-report.md\n`);
  process.exit(1);
}

console.log(`[OK] Ownership guard passed for ${spec.id} (${changedSet.size} changed file(s), 0 violations).`);
