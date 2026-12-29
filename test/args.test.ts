import { expect, test } from 'vitest';
import { project } from './project.ts';

const THREE_STAGES = `
stages:
  - { name: static checks, steps: [{ name: lint, run: 'true' }] }
  - { name: unit tests, steps: [{ name: vitest, run: 'true' }] }
  - { name: e2e, prepare: { name: browser, run: echo > prepared }, steps: [{ name: playwright, run: 'true' }] }
`;

test('shouldSkipEveryNamedStageAndSayItDid', async () => {
  const sut = project(THREE_STAGES);

  const result = await sut.gate(['--skip', 'e2e', '--skip=static checks']);

  expect(result).toEqual({
    code: 0,
    lines: ['static checks ... skipped (--skip)', 'e2e ... skipped (--skip)', 'vitest ... ok (Ns)', 'GATE PASSED'],
  });
  expect(sut.has('prepared')).toBe(false);
});

test.each([
  [['--skip', 'e2'], 'gate: no stage named "e2". Stages: static checks, unit tests, e2e'],
  [['--skip'], "gate: Option '--skip <value>' argument missing"],
  [['--only', 'e2e'], "gate: Unknown option '--only'"],
  [['e2e'], "gate: Unexpected argument 'e2e'"],
])('shouldRunNothingForTheArguments %j', async (args, message) => {
  const sut = project(THREE_STAGES);

  const { code, lines } = await sut.gate(args);

  expect(code).toBe(2);
  expect(lines[0]).toContain(message);
  expect(sut.has('.gate-logs')).toBe(false);
});

test('shouldDescribeItsOptions', async () => {
  const { code, lines } = await project().gate(['--help']);

  expect(code).toBe(0);
  expect(lines.join('\n')).toContain('--skip <stage>');
});

test('shouldPrintTheVersionOfThePackage', async () => {
  const result = await project().gate(['--version']);

  expect(result).toEqual({ code: 0, lines: ['0.1.0'] });
});
