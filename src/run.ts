import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { HELP, readArgs, version } from './args.ts';
import { readConfig } from './config.ts';
import { runStages, type Stage } from './stages.ts';
import { LOG_DIR, stepRunner, type Context } from './steps.ts';

const EXIT_PASSED = 0;
const EXIT_FAILED = 1;
const EXIT_USAGE = 2;

async function runGate(stages: Stage[], context: Context): Promise<number> {
  const logs = resolve(context.cwd, LOG_DIR);
  rmSync(logs, { recursive: true, force: true });
  mkdirSync(logs);
  const { passed, failedSteps, failedStage, skippedStages } = await runStages(stages, stepRunner(context));
  for (const stage of skippedStages) context.write(`${stage} ... skipped (${failedStage} failed)`);
  context.write(passed ? 'GATE PASSED' : `GATE FAILED: ${failedSteps.join(', ')}`);
  return passed ? EXIT_PASSED : EXIT_FAILED;
}

function usageError(context: Context, problems: string[]): number {
  problems.forEach(context.write);
  return EXIT_USAGE;
}

async function runSelected(skip: string[], context: Context): Promise<number> {
  const config = readConfig(context.cwd);
  if ('problems' in config) return usageError(context, config.problems);
  const names = config.stages.map((stage) => stage.name);
  const unknown = skip.filter((name) => !names.includes(name));
  if (unknown.length > 0) {
    const list = names.join(', ');
    return usageError(
      context,
      unknown.map((name) => `gate: no stage named "${name}". Stages: ${list}`),
    );
  }
  for (const name of names) if (skip.includes(name)) context.write(`${name} ... skipped (--skip)`);
  return runGate(
    config.stages.filter((stage) => !skip.includes(stage.name)),
    context,
  );
}

export async function run(args: string[], context: Context): Promise<number> {
  let options: ReturnType<typeof readArgs>;
  try {
    options = readArgs(args);
  } catch (error) {
    return usageError(context, [`gate: ${(error as Error).message}`, HELP]);
  }
  if (options.help || options.version) {
    context.write(options.help ? HELP : version());
    return EXIT_PASSED;
  }
  return runSelected(options.skip, context);
}
