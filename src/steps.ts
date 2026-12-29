import { spawn } from 'node:child_process';
import { appendFileSync, closeSync, openSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Step, StepRunner } from './stages.ts';

export const LOG_DIR = '.gate-logs';

export interface Context {
  cwd: string;
  env: NodeJS.ProcessEnv;
  write: (line: string) => void;
}

export function logName(step: Step): string {
  return `${step.name.replaceAll(' ', '-')}.log`;
}

function spawnToLog(command: string, log: string, { cwd, env }: Context): Promise<boolean> {
  const fd = openSync(log, 'w');
  const child = spawn(command, { cwd, env, shell: true, stdio: ['ignore', fd, fd] });
  closeSync(fd);
  return new Promise((done) => {
    /* v8 ignore next 4 -- only a missing shell raises this */
    child.on('error', (error) => {
      appendFileSync(log, `\n${String(error)}\n`);
      done(false);
    });
    child.on('close', (status) => done(status === 0));
  });
}

function showInCi(step: Step, log: string, { env, write }: Context): void {
  if (!env['CI']) return;
  write(`::group::${step.name} log`);
  write(readFileSync(log, 'utf8'));
  write('::endgroup::');
}

async function runLoggedStep(step: Step, context: Context): Promise<boolean> {
  const shown = join(LOG_DIR, logName(step));
  const log = resolve(context.cwd, shown);
  const start = performance.now();
  const ok = await spawnToLog(step.run, log, context);
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  context.write(`${step.name} ... ${ok ? `ok (${seconds}s)` : `FAILED (${seconds}s) → ${shown}`}`);
  if (!ok) showInCi(step, log, context);
  return ok;
}

export function stepRunner(context: Context): StepRunner {
  return async (step) => {
    try {
      return await runLoggedStep(step, context);
    } catch (error) {
      context.write(`${step.name} ... FAILED: ${String(error)}`);
      return false;
    }
  };
}
