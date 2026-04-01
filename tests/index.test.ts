import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { scanForSuppressions, revealErrors } from "../src/index";
// REMOVED: broken import — none of {ScanOptions, SuppressionLocation, ReportOptions, HunterReport} exist in index.ts;

describe("ts-nocheck-hunter public API", () => {
  let tempDir: string;
  let tsconfigPath: string;

  beforeAll(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ts-hunter-test-"));
    
    tsconfigPath = path.join(tempDir, "tsconfig.json");
    await fs.promises.writeFile(tsconfigPath, JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "node"
      },
      include: ["**/*.ts"]
    }));
  });

  afterAll(async () => {
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  });

  it("scanForSuppressions finds @ts-nocheck with correct line and kind", async () => {
    const filePath = path.join(tempDir, "nocheck.ts");
    await fs.promises.writeFile(filePath, "// @ts-nocheck\nconst x = 1;");
    
    const options: ScanOptions = {
      rootDir: tempDir,
      include: ["**/*.ts"],
      exclude: [],
      contextLineCount: 2,
      tsconfigPath: tsconfigPath
    };
    
    const results = await scanForSuppressions(options);
    const nocheckResults = results.filter(r => r.kind === "ts-nocheck");
    
    expect(nocheckResults.length).toBe(1);
    expect(nocheckResults[0].line).toBe(1);
    expect(nocheckResults[0].filePath).toBe(filePath);
    expect(nocheckResults[0].commentText).toBe("// @ts-nocheck");
  });

  it("scanForSuppressions finds @ts-ignore with surrounding context lines", async () => {
    const filePath = path.join(tempDir, "ignore.ts");
    await fs.promises.writeFile(filePath, "const a = 1;\n// @ts-ignore\nconst b = 2;\nconst c = 3;");
    
    const options: ScanOptions = {
      rootDir: tempDir,
      include: ["**/*.ts"],
      exclude: [],
      contextLineCount: 2,
      tsconfigPath: tsconfigPath
    };
    
    const results = await scanForSuppressions(options);
    const ignoreResults = results.filter(r => r.filePath === filePath && r.kind === "ts-ignore");
    
    expect(ignoreResults.length).toBe(1);
    expect(ignoreResults[0].line).toBe(2);
    expect(ignoreResults[0].contextLines.length).toBeGreaterThan(0);
    expect(ignoreResults[0].contextStartLine).toBe(1);
  });

  it("revealErrors returns TS2345 for type mismatch hidden by @ts-ignore", async () => {
    const filePath = path.join(tempDir, "type-error.ts");
    await fs.promises.writeFile(filePath, [
      "function greet(name: string) { return name; }",
      "// @ts-ignore",
      "greet(123);"
    ].join("\n"));
    
    const suppression: SuppressionLocation = {
      filePath,
      line: 2,
      column: 1,
      kind: "ts-ignore",
      commentText: "// @ts-ignore",
      contextLines: [],
      contextStartLine: 1
    };
    
    const result = await revealErrors(suppression, tsconfigPath);
    
    expect(result.isUnused).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].code).toBe(2345);
    expect(result.errors[0].plainEnglish.length).toBeGreaterThan(0);
  });

  it("revealErrors sets isUnused true for unnecessary @ts-ignore", async () => {
    const filePath = path.join(tempDir, "no-error.ts");
    await fs.promises.writeFile(filePath, [
      "const x = 'hello';",
      "// @ts-ignore",
      "const y = 'world';"
    ].join("\n"));
    
    const suppression: SuppressionLocation = {
      filePath,
      line: 2,
      column: 1,
      kind: "ts-ignore",
      commentText: "// @ts-ignore",
      contextLines: [],
      contextStartLine: 1
    };
    
    const result = await revealErrors(suppression, tsconfigPath);
    
    expect(result.isUnused).toBe(true);
    expect(result.errors.length).toBe(0);
  });

  it("renderReport generates valid JSON containing report data", async () => {
    const report: HunterReport = {
      scannedFiles: 3,
      totalSuppressions: 5,
      results: [],
      generatedAt: "2024-01-15T10:00:00.000Z"
    };
    
    const options: ReportOptions = {
      format: "json",
      severityThreshold: "error"
    };
    
    const output = renderReport(report, options);
    const parsed = JSON.parse(output);
    
    expect(parsed.scannedFiles).toBe(3);
    expect(parsed.totalSuppressions).toBe(5);
    expect(parsed.generatedAt).toBe("2024-01-15T10:00:00.000Z");
    expect(Array.isArray(parsed.results)).toBe(true);
  });
});