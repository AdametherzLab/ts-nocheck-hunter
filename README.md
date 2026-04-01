[![CI](https://github.com/AdametherzLab/ts-nocheck-hunter/actions/workflows/ci.yml/badge.svg)](https://github.com/AdametherzLab/ts-nocheck-hunter/actions) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) [![npm version](https://img.shields.io/npm/v/@adametherzlab/ts-nocheck-hunter)](https://www.npmjs.com/package/@adametherzlab/ts-nocheck-hunter)

# ts-nocheck-hunter 🎯

## Features

- 🔍 **Finds every suppression** — Locates all `@ts-nocheck` and `@ts-ignore` comments across your codebase
- 🔬 **Reveals hidden errors** — Temporarily removes each suppression and runs targeted type checking to expose the real TypeScript diagnostics
- 📊 **Smart prioritization** — Sorts results by severity (error > warning > suggestion) so you tackle the scary stuff first
- 🖨️ **Multiple output formats** — JSON for CI pipelines, Markdown for PRs, or beautiful ASCII tables for your terminal
- ⚡ **Fast & targeted** — Only recompiles affected files instead of full project rebuilds

## Installation

```bash
# npm
npm install @adametherzlab/ts-nocheck-hunter

# bun
bun add @adametherzlab/ts-nocheck-hunter
```

## Why This Matters

AI assistants like Cursor, Copilot, and Claude Code are notorious for "fixing" TypeScript errors by slapping `// @ts-ignore` or `// @ts-nocheck` on your code. It compiles, it ships, but you've silently disabled type safety across entire files. 

## Quick Start

```typescript
// REMOVED external import: import { scanForSuppressions, revealAllErrors } from "@adametherzlab/ts-nocheck-hunter";
import * as path from "path";

// Find all suppressions in your src directory
const suppressions = await scanForSuppressions({
  targetDir: path.join(process.cwd(), "src"),
  include: ["**/*.ts", "**/*.tsx"],
  exclude: ["**/*.test.ts", "**/node_modules/**"]
});

// Reveal what errors they're actually hiding
const results = await revealAllErrors(suppressions, process.cwd());

console.log(`Found ${results.length} suppressed errors`);
```

## CLI Usage

```bash
# Scan current directory with table output (default)
npx ts-nocheck-hunter

# Output as JSON for CI processing
npx ts-nocheck-hunter --format json --output ./suppressions.json

# Generate a Markdown report for your PR description
npx ts-nocheck-hunter --format markdown --output TYPE_DEBT_REPORT.md

# Target specific directory with custom tsconfig
npx ts-nocheck-hunter --dir ./packages/core --tsconfig ./packages/core/tsconfig.json
```

### CLI Flags

| Flag | Description | Default |
|------|-------------|---------|
| `--dir` | Directory to scan | `.` |
| `--tsconfig` | Path to tsconfig.json | `./tsconfig.json` |
| `--format` | Output style: `table`, `json`, `markdown` | `table` |
| `--output` | Write report to file (optional) | stdout |
| `--severity` | Minimum severity: `error`, `warning`, `suggestion` | `warning` |

## API Reference

### `scanForSuppressions(options)`

Scans your project for `@ts-nocheck` and `@ts-ignore` comments.

```typescript
// REMOVED external import: import { scanForSuppressions } from "@adametherzlab/ts-nocheck-hunter";
// REMOVED external import: import type { ScanOptions, SuppressionLocation } from "@adametherzlab/ts-nocheck-hunter";

const options: ScanOptions = {
  targetDir: "./src",
  include: ["**/*.ts"],
  exclude: ["**/*.d.ts"]
};

const suppressions: SuppressionLocation[] = await scanForSuppressions(options);
```

**Returns:** `Promise<SuppressionLocation[]>` — Array of suppression locations with file paths, line numbers, and comment types.

### `revealErrors(suppression, projectRoot)`

```typescript
// REMOVED external import: import { revealErrors } from "@adametherzlab/ts-nocheck-hunter";
// REMOVED external import: import type { SuppressionLocation, SuppressionResult } from "@adametherzlab/ts-nocheck-hunter";

const result: SuppressionResult = await revealErrors(suppression, "./");
console.log(result.revealedErrors[0]?.message);
```

**Returns:** `Promise<SuppressionResult>` — The revealed diagnostics with error codes, messages, and severity levels.

### `revealAllErrors(suppressions, projectRoot)`

```typescript
// REMOVED external import: import { revealAllErrors } from "@adametherzlab/ts-nocheck-hunter";
// REMOVED external import: import type { SuppressionLocation, SuppressionResult } from "@adametherzlab/ts-nocheck-hunter";

const results: SuppressionResult[] = await revealAllErrors(suppressions, "./");
```

**Returns:** `Promise<SuppressionResult[]>` — Array of results mapping each suppression to its underlying errors.

## Output Examples

### ASCII Table (Terminal)
```
╔════════════════════════════════════════════════════════════════════════════════╗
║ FILE                          │ LINE │ TYPE        │ ERROR                    ║
╠════════════════════════════════════════════════════════════════════════════════╣
║ src/api/client.ts             │ 42   │ @ts-ignore  │ TS2345: Argument of type ║
║                               │      │             │ 'string' is not assignable║
║                               │      │             │ to parameter of type     ║
║                               │      │             │ 'number'.                ║
╠════════════════════════════════════════════════════════════════════════════════╣
║ src/utils/helpers.ts          │ 1    │ @ts-nocheck │ TS7006: Parameter 'x'    ║
║                               │      │             │ implicitly has an 'any'  ║
║                               │      │             │ type.                    ║
╚════════════════════════════════════════════════════════════════════════════════╝
```

### JSON Output
```json
{
  "summary": {
    "totalSuppressions": 2,
    "totalErrors": 3,
    "filesAffected": 2
  },
  "results": [
    {
      "filePath": "src/api/client.ts",
      "line": 42,
      "type": "@ts-ignore",
      "revealedErrors": [
        {
          "code": "TS2345",
          "message": "Argument of type 'string' is not assignable to parameter of type 'number'.",
          "severity": "error"
        }
      ]
    }
  ]
}
```

### Markdown Output
```markdown
## TypeScript Suppression Report

| File | Line | Type | Error |
|------|------|------|-------|
| `src/api/client.ts` | 42 | @ts-ignore | TS2345: Argument of type 'string' is not assignable to parameter of type 'number'. |
```

## Advanced Usage

```typescript
// REMOVED external import: import { scanForSuppressions, revealAllErrors } from "@adametherzlab/ts-nocheck-hunter";
import * as path from "path";
import * as fs from "fs";

const suppressions = await scanForSuppressions({
  targetDir: path.join(process.cwd(), "src")
});

const results = await revealAllErrors(suppressions, process.cwd());

// Group by error code to batch fixes
const grouped = results.reduce((acc, result) => {
  result.revealedErrors.forEach(err => {
    if (!acc[err.code]) acc[err.code] = [];
    acc[err.code].push({
      file: result.filePath,
      line: result.line,
      message: err.message
    });
  });
  return acc;
}, {} as Record<string, unknown[]>);

fs.writeFileSync(
  path.join(process.cwd(), "type-debt.json"),
  JSON.stringify(grouped, null, 2)
);
```

## CI Integration

Add this to your `.github/workflows/ci.yml` to prevent new suppressions from creeping in:

```yaml
name: Type Safety Check

on: [push, pull_request]

jobs:
  ts-hunter:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          
      - name: Check for TypeScript Suppressions
        run: |
          npx @adametherzlab/ts-nocheck-hunter --format json --output suppressions.json
          
          # Fail if any errors found
          if [ $(jq '.summary.totalErrors' suppressions.json) -gt 0 ]; then
            echo "::error::Found TypeScript suppressions hiding errors!"
            cat suppressions.json | jq '.results[] | select(.revealedErrors | length > 0)'
            exit 1
          fi
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md)

## License

MIT (c) [AdametherzLab](https://github.com/AdametherzLab)