import { expect, test } from 'vitest';
import { project } from './project.ts';

const PASSING = `
stages:
  - name: static checks
    steps:
      - { name: type check, run: echo typed }
`;

test('shouldPrintOneLineForEachStepAndKeepItsOutputInALog', async () => {
  const sut = project(PASSING);

  const result = await sut.gate();

  expect(result).toEqual({ code: 0, lines: ['type check ... ok (Ns)', 'GATE PASSED'] });
  expect(sut.read('.gate-logs/type-check.log')).toBe('typed\n');
});

const FAILING = `
stages:
  - name: static checks
    steps:
      - { name: lint, run: echo broken >&2; exit 1 }
      - { name: format, run: exit 3 }
      - { name: types, run: 'true' }
  - name: unit tests
    steps:
      - { name: vitest, run: echo ran > ran.txt }
`;

test('shouldReportEveryFailedStepWithItsLogAndSkipLaterStages', async () => {
  const sut = project(FAILING);

  const { code, lines } = await sut.gate();

  expect(code).toBe(1);
  expect(lines).toEqual(expect.arrayContaining(['lint ... FAILED (Ns) → .gate-logs/lint.log', 'types ... ok (Ns)']));
  expect(lines.slice(-2)).toEqual(['unit tests ... skipped (static checks failed)', 'GATE FAILED: lint, format']);
  expect(sut.read('.gate-logs/lint.log')).toBe('broken\n');
  expect(sut.has('ran.txt')).toBe(false);
});

test('shouldPrintTheLogOfAFailedStepInAGroupOnCi', async () => {
  const sut = project(`stages: [{ name: checks, steps: [{ name: lint, run: echo broken; exit 1 }] }]`);

  const { lines } = await sut.gate([], { CI: 'true' });

  expect(lines.slice(1, 4)).toEqual(['::group::lint log', 'broken\n', '::endgroup::']);
});

test('shouldRemoveTheLogsOfAnEarlierRun', async () => {
  const sut = project(PASSING);
  await sut.gate();
  sut.write('.gate-logs/stale.log', 'old');

  await sut.gate();

  expect(sut.list('.gate-logs')).toEqual(['type-check.log']);
});

test('shouldFailAStepThatCannotBeStartedAndStillRunTheOthers', async () => {
  const name = 'x'.repeat(300);
  const sut = project(
    `stages: [{ name: checks, steps: [{ name: ${name}, run: 'true' }, { name: lint, run: 'true' }] }]`,
  );

  const { code, lines } = await sut.gate();

  expect(code).toBe(1);
  expect(lines).toEqual(expect.arrayContaining([expect.stringContaining('ENAMETOOLONG'), 'lint ... ok (Ns)']));
});
