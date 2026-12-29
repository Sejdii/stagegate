import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import { run } from '../src/run.ts';

export function project(gateYml?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'stagegate-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  if (gateYml !== undefined) writeFileSync(join(dir, 'gate.yml'), gateYml);
  return {
    async gate(args: string[] = [], env: Record<string, string> = {}) {
      const lines: string[] = [];
      const code = await run(args, {
        cwd: dir,
        env: { PATH: process.env['PATH'], ...env },
        write: (line) => lines.push(line.replace(/\(\d+\.\ds\)/, '(Ns)')),
      });
      return { code, lines };
    },
    has: (path: string) => existsSync(join(dir, path)),
    read: (path: string) => readFileSync(join(dir, path), 'utf8'),
    write: (path: string, content: string) => writeFileSync(join(dir, path), content),
    list: (path: string) => readdirSync(join(dir, path)).sort(),
  };
}
