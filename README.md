# stagegate

A quality gate in stages. The screen gets one line per step, and the details go to log files, so a large
failure does not flood a terminal or the context of a coding agent.

## Install

```sh
pnpm add -D stagegate   # or: npm install -D stagegate
```

Node 22 or newer.

## Set up

Add a `gate.yml` next to `package.json`:

```yaml
stages:
  - name: static checks
    steps:
      - { name: eslint, run: pnpm run lint }
      - { name: typecheck, run: pnpm run typecheck }
  - name: unit tests
    steps:
      - { name: unit tests, run: pnpm run test }
  - name: e2e
    prepare: { name: playwright browser, run: pnpm exec playwright install chromium }
    steps:
      - { name: playwright, run: pnpm run e2e }
```

Add a script to `package.json` and `.gate-logs` to `.gitignore`:

```json
{ "scripts": { "gate": "gate" } }
```

## Run

```console
$ pnpm gate
eslint ... ok (3.1s)
typecheck ... FAILED (4.0s) → .gate-logs/typecheck.log
unit tests ... skipped (static checks failed)
e2e ... skipped (static checks failed)
GATE FAILED: typecheck
```

- Stages run in order. The steps of a stage run in parallel, so every failure of a stage is reported.
- A failed stage skips the later ones.
- `prepare` runs before the steps of its stage.
- Commands run in a shell, in the current folder.
- `.gate-logs/` is emptied at the start of each run.
- When the `CI` variable is set, the log of each failed step is also printed, in a group that GitHub Actions can fold.

## Options

| Option           | Meaning                                 |
| ---------------- | --------------------------------------- |
| `--skip <stage>` | Do not run this stage. Can be repeated. |
| `--help`         | Show the help.                          |
| `--version`      | Show the version.                       |

Exit codes: `0` passed, `1` a step failed, `2` wrong arguments or `gate.yml`.
