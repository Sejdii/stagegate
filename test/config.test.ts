import { expect, test } from 'vitest';
import { project } from './project.ts';

async function rejection(gateYml?: string) {
  const sut = project(gateYml);
  const result = await sut.gate();
  return { ...result, ran: sut.has('.gate-logs') };
}

const stageWith = (step: string) => `stages: [{ name: checks, steps: [${step}] }]`;

test.each([
  ['a missing file', undefined, 'gate.yml: not found in the current folder'],
  ['an empty file', '', 'gate.yml: must be a mapping with a "stages" list'],
  ['an unknown top-level key', `${stageWith('{ name: a, run: b }')}\nstage: 1`, 'gate.yml: unknown key "stage"'],
  ['no stages', 'stages: []', 'gate.yml: stages: must be a non-empty list'],
  ['a stage that is not a mapping', 'stages: [lint]', 'gate.yml: stages[0]: must be a mapping'],
  ['a stage without steps', 'stages: [{ name: a }]', 'gate.yml: stages[0].steps: must be a non-empty list'],
  ['a misspelt key', stageWith('{ name: a, rnu: b }'), 'gate.yml: stages[0].steps[0]: unknown key "rnu"'],
  [
    'a command that is not text',
    stageWith('{ name: a, run: true }'),
    'gate.yml: stages[0].steps[0].run: must be non-empty text',
  ],
  [
    'a step name with a slash',
    stageWith('{ name: a/b, run: c }'),
    'gate.yml: stages[0].steps[0].name: must not contain "/" or "\\"',
  ],
  [
    'two steps that share a log file',
    stageWith('{ name: a b, run: c }, { name: a-b, run: c }'),
    'gate.yml: steps "a b" and "a-b" would write the same log file',
  ],
  ['a step that is not a mapping', stageWith('lint'), 'gate.yml: stages[0].steps[0]: must be a mapping'],
  [
    'step names that differ only in case',
    stageWith('{ name: Lint, run: c }, { name: lint, run: c }'),
    'gate.yml: steps "Lint" and "lint" would write the same log file',
  ],
  [
    'two stages with one name',
    'stages: [{ name: a, steps: [{ name: b, run: c }] }, { name: a, steps: [{ name: d, run: c }] }]',
    'gate.yml: two stages are named "a"',
  ],
])('shouldRunNothingAndExplain %s', async (_case, gateYml, message) => {
  const { code, lines, ran } = await rejection(gateYml);

  expect({ code, ran }).toEqual({ code: 2, ran: false });
  expect(lines).toContain(message);
});

test('shouldRunNothingWhenTheFileIsNotValidYaml', async () => {
  const { code, lines } = await rejection('stages: [');

  expect(code).toBe(2);
  expect(lines[0]).toMatch(/^gate\.yml: /);
});

test('shouldReportEveryProblemAtOnce', async () => {
  const { lines } = await rejection(stageWith('{ name: a }, { run: b }'));

  expect(lines).toEqual([
    'gate.yml: stages[0].steps[0].run: must be non-empty text',
    'gate.yml: stages[0].steps[1].name: must be non-empty text',
  ]);
});
