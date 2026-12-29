import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

export const HELP = `Usage: gate [--skip <stage>]...

Runs the stages of gate.yml in order, and the steps of a stage in parallel.
A failed stage skips the later ones. The output of each step goes to .gate-logs/.

Options:
  --skip <stage>  Do not run this stage. Can be repeated.
  --help          Show this help.
  --version       Show the version.

Exit codes: 0 passed, 1 a step failed, 2 wrong arguments or gate.yml.`;

export function version(): string {
  const manifest = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
  return (JSON.parse(manifest) as { version: string }).version;
}

export function readArgs(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      skip: { type: 'string', multiple: true, default: [] },
      help: { type: 'boolean', default: false },
      version: { type: 'boolean', default: false },
    },
  });
  return values;
}
