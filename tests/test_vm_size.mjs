#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// The dispatch loop of the browser's VM has to stay small enough for V8 to compile.
//
// V8 optimizes a function up to `--max-optimized-bytecode-size`, 61 440 bytes.
// Past it the function runs interpreted for ever, and nothing says so: every
// answer is still right. On 2026-12-25 two lines took `exec` from 59 941 to
// 61 639 bytes, and a loop of `%` ran 8.7 times slower. This fails before that,
// with room for a few more instructions.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LIMIT = 61440, ROOM = 4096;
const dir = mkdtempSync(join(tmpdir(), 'zy-vm-size-'));
try {
  const program = join(dir, 'a.zy');
  writeFileSync(program, '>> 1 ¶\n');
  const runner = fileURLToPath(new URL('./run_one_vm.mjs', import.meta.url));
  const { stdout } = spawnSync('node', ['--print-bytecode', '--print-bytecode-filter=exec', runner, program],
    { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  const sizes = [...stdout.matchAll(/^Bytecode length: (\d+)$/gm)].map(m => Number(m[1]));
  const size = Math.max(0, ...sizes);
  if (size < 10000) {
    console.log(`✗ the size of exec was not found (largest seen: ${size}) — has node's --print-bytecode changed?`);
    process.exitCode = 1;
  } else if (size > LIMIT - ROOM) {
    console.log(`✗ exec takes ${size} bytes of bytecode; V8 stops compiling at ${LIMIT}, and ${ROOM} are kept free`);
    console.log('  move an instruction that touches neither ip nor the frame to `rare` (src/zymbol/vm/machine.js)');
    process.exitCode = 1;
  } else console.log(`✓ exec takes ${size} bytes of bytecode, of the ${LIMIT} V8 compiles`);
} finally { rmSync(dir, { recursive: true, force: true }); }
