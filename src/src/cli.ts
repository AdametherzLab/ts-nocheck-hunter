#!/usr/bin/env node

import * as path from "path";
import * as fs from "fs";
import type { ScanOptions, ReportOptions, ReportFormat, DiagnosticSeverity, SuppressionResult } from "./types.js";
import { scanProject } from "./scanner.js";
import { generateReport } from "./reporter.js";

interface CliOptions {
  readonly scan: ScanOptions;
  readonly report: ReportOptions;
  readonly help: boolean;
  readonly version: boolean;
}

function parseSeverity(value: string): DiagnosticSeverity {
  switch (value.toLowerCase()) {
    case "error": return DiagnosticSeverity.Error;
    case "warning": return DiagnosticSeverity.Warning;
    case "suggestion": return DiagnosticSeverity.Suggestion;
    case "message": return DiagnosticSeverity.Message;
    default: throw new Error(`Invalid severity: ${value}. Use error, warning, suggestion, or message`);
  }
}

function parseFormat(value: string): ReportFormat {
  switch (value.toLowerCase()) {
    case "json": return ReportFormat.Json;
    case "markdown": case "md": return ReportFormat.Markdown;
    case "text": case "table": return ReportFormat.Text;
    default: throw new Error(`Invalid format: ${value}. Use json, markdown, or text`);
  }
}

function parseArgs(argv: readonly string[]): CliOptions {
  const args = argv.slice(2);
  let format = ReportFormat.Text;
  let severityThreshold: DiagnosticSeverity | undefined;
  let outputPath: string | undefined;
  let maxResults: number | undefined;
  let maxFiles: number | undefined;
  const includePatterns: string[] = [];
  const excludePatterns: string[] = ["**/node_modules/**", "**/*.d.ts"];
  let tsConfigPath: string | undefined;
  let help = false;
  let version = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = (): string => {
      const val = args[++i];
      if (val === undefined) throw new Error(`${arg} requires a value`);
      return val;
    };
    
    switch (arg) {
      case "-h": case "--help": help = true; break;
      case "-v": case "--version": version = true; break;
      case "-f": case "--format": format = parseFormat(next()); break;
      case "-s": case "--severity-threshold": severityThreshold = parseSeverity(next()); break;
      case "-o": case "--output": outputPath = next(); break;
      case "-m": case "--max-results": 
        maxResults = parseInt(next(), 10);
        if (isNaN(maxResults) || maxResults < 1) throw new Error("--max-results must be a positive integer");
        break;
      case "--max-files": 
        maxFiles = parseInt(next(), 10);
        if (isNaN(maxFiles) || maxFiles < 1) throw new Error("--max-files must be a positive integer");
        break;
      case "-i": case "--include": includePatterns.push(next()); break;
      case "-e": case "--exclude": excludePatterns.push(next()); break;
      case "-t": case "--tsconfig": tsConfigPath = next(); break;
      default:
        if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}`);
        includePatterns.push(arg);
    }
  }

  if (includePatterns.length === 0) includePatterns.push("src/**/*.ts");

  return {
    scan: { includePatterns, excludePatterns, tsConfigPath, maxFiles },
    report: { format, severityThreshold, maxResults, includeContext: true, outputPath },
    help,
    version
  } satisfies CliOptions;
}

function printHelp(): void {
  console.log(`ts-nocheck-hunter [options] [patterns...]

Options:
  -f, --format <type>          Output format: json, markdown, text (default: text)
  -s, --severity-threshold <l> Minimum severity: error, warning, suggestion, message
  -o, --output <path>          Write report to file instead of stdout
  -m, --max-results <n>        Limit number of results
  --max-files <n>              Maximum files to scan
  -i, --include <pattern>      Include pattern (repeatable)
  -e, --exclude <pattern>      Exclude pattern (repeatable)
  -t, --tsconfig <path>        Path to tsconfig.json
  -h, --help                   Show help
  -v, --version                Show version`);
}

function getVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"));
    return pkg.version || "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function filterBySeverity(results: readonly SuppressionResult[], threshold: DiagnosticSeverity): readonly SuppressionResult[] {
  const order = [DiagnosticSeverity.Error, DiagnosticSeverity.Warning, DiagnosticSeverity.Suggestion, DiagnosticSeverity.Message];
  const idx = order.indexOf(threshold);
  return results.filter(r => r.revealedErrors.some(e => order.indexOf(e.severity) <= idx));
}

async function main(): Promise<number> {
  try {
    const { scan, report, help, version } = parseArgs(process.argv);
    
    if (help) { printHelp(); return 0; }
    if (version) { console.log(getVersion()); return 0; }

    console.error("Scanning for suppression comments...");
    const results = await scanProject(scan);
    
    if (results.length === 0) {
      console.error("No suppression comments found.");
      return 0;
    }

    const filtered = report.severityThreshold ? filterBySeverity(results, report.severityThreshold) : results;
    
    if (filtered.length === 0) {
      console.error(`No suppressions found with severity >= ${report.severityThreshold}`);
      return 0;
    }

    const output = generateReport(filtered, report);
    
    if (report.outputPath) {
      fs.writeFileSync(report.outputPath, output, "utf-8");
      console.error(`Report written to ${report.outputPath}`);
    } else {
      console.log(output);
    }

    return 1;
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : "Unknown error"}`);
    return 2;
  }
}

main().then(code => process.exit(code));