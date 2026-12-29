import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import type { Stage, Step } from './stages.ts';
import { logName } from './steps.ts';

export const CONFIG_FILE = 'gate.yml';

export type Config = { stages: Stage[] } | { problems: string[] };

type Mapping = Record<string, unknown>;

function isMapping(value: unknown): value is Mapping {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

class Checker {
  readonly problems: string[] = [];

  add(where: string, problem: string): void {
    this.problems.push(where ? `${where}: ${problem}` : problem);
  }

  mapping(value: unknown, where: string, keys: string[]): Mapping | undefined {
    if (!isMapping(value)) {
      this.add(where, 'must be a mapping');
      return undefined;
    }
    for (const key of Object.keys(value)) if (!keys.includes(key)) this.add(where, `unknown key "${key}"`);
    return value;
  }

  list(value: unknown, where: string): unknown[] {
    if (Array.isArray(value) && value.length > 0) return value;
    this.add(where, 'must be a non-empty list');
    return [];
  }

  text(value: unknown, where: string): string {
    if (typeof value === 'string' && value.trim()) return value;
    this.add(where, 'must be non-empty text');
    return '';
  }
}

function toStep(value: unknown, where: string, check: Checker): Step {
  const step = check.mapping(value, where, ['name', 'run']);
  if (!step) return { name: '', run: '' };
  const name = check.text(step['name'], `${where}.name`);
  if (/[/\\]/.test(name)) check.add(`${where}.name`, 'must not contain "/" or "\\"');
  return { name, run: check.text(step['run'], `${where}.run`) };
}

function toStage(value: unknown, where: string, check: Checker): Stage {
  const stage = check.mapping(value, where, ['name', 'prepare', 'steps']);
  if (!stage) return { name: '', steps: [] };
  const name = check.text(stage['name'], `${where}.name`);
  const prepare = 'prepare' in stage ? toStep(stage['prepare'], `${where}.prepare`, check) : undefined;
  const steps = check
    .list(stage['steps'], `${where}.steps`)
    .map((step, i) => toStep(step, `${where}.steps[${i}]`, check));
  return { name, prepare, steps };
}

function checkUniqueNames(stages: Stage[], check: Checker): void {
  const stageNames = new Set<string>();
  const logs = new Map<string, string>();
  for (const { name, prepare, steps } of stages) {
    if (name && stageNames.has(name)) check.add('', `two stages are named "${name}"`);
    stageNames.add(name);
    for (const step of prepare ? [prepare, ...steps] : steps) {
      if (!step.name) continue;
      const log = logName(step).toLowerCase();
      const other = logs.get(log);
      if (other) check.add('', `steps "${other}" and "${step.name}" would write the same log file`);
      logs.set(log, step.name);
    }
  }
}

function toStages(document: unknown, check: Checker): Stage[] {
  if (!isMapping(document)) {
    check.add('', 'must be a mapping with a "stages" list');
    return [];
  }
  check.mapping(document, '', ['stages']);
  const stages = check.list(document['stages'], 'stages').map((stage, i) => toStage(stage, `stages[${i}]`, check));
  checkUniqueNames(stages, check);
  return stages;
}

function parseYaml(text: string, check: Checker): Stage[] {
  try {
    return toStages(parse(text), check);
  } catch (error) {
    check.add('', (error as Error).message);
    return [];
  }
}

export function readConfig(cwd: string): Config {
  const check = new Checker();
  const path = resolve(cwd, CONFIG_FILE);
  let stages: Stage[] = [];
  if (existsSync(path)) stages = parseYaml(readFileSync(path, 'utf8'), check);
  else check.add('', 'not found in the current folder');
  if (check.problems.length === 0) return { stages };
  return { problems: check.problems.map((problem) => `${CONFIG_FILE}: ${problem}`) };
}
