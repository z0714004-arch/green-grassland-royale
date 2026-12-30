import { spawnSync } from 'node:child_process';
import { getWindowSpec } from './windows.mjs';

const windowId = process.argv[2];
if (!windowId) {
  console.error('Usage: npm run verify:window -- <w01..w10>');
  process.exit(1);
}

const spec = getWindowSpec(windowId);
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const steps = [
  { name: 'Ownership Guard', cmd: process.execPath, args: ['scripts/check-ownership.mjs', spec.id] },
  { name: 'TypeScript Strict Check', cmd: npmBin, args: ['run', 'typecheck'] },
  { name: 'Vitest Suite', cmd: npmBin, args: ['test'] },
  { name: 'Vite Production Build', cmd: npmBin, args: ['run', 'build'] },
];

for (const step of steps) {
  console.log(`\n=== [${spec.id}] ${step.name} ===`);
  const res = spawnSync(step.cmd, step.args, {
    stdio: 'inherit',
    shell: process.platform === 'win32' && step.cmd.endsWith('.cmd'),
  });
  if (res.status !== 0) {
    console.error(`\n[FAILED] ${step.name} failed for window ${spec.id}.`);
    process.exit(res.status ?? 1);
  }
}

console.log(`\n[PASS] Window ${spec.id} (${spec.title}) passed ALL verification gates!`);
