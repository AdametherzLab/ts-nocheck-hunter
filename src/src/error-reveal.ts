import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { spawn } from "child_process";
import type {
  SuppressionLocation,
  SuppressionResult,
  RevealedError,
  DiagnosticSeverity
} from "./types.js";

/**
 * Map TypeScript compiler severity strings to DiagnosticSeverity enum.
 */
function mapTscSeverity(severity: string): DiagnosticSeverity {
  const normalized = severity.toLowerCase();
  if (normalized === "error") return DiagnosticSeverity.Error;
  if (normalized === "warning") return DiagnosticSeverity.Warning;
  if (normalized === "suggestion") return DiagnosticSeverity.Suggestion;
  return DiagnosticSeverity.Message;
}

/**
 * Parse TypeScript compiler output into structured error objects.
 * @param output - Raw compiler output (stdout + stderr)
 * @param targetFile - Absolute path to the file being analyzed
 * @returns Array of revealed errors with normalized paths
 */
function parseTypeScriptOutput(output: string, targetFile: string): readonly RevealedError[] {
  const errors: RevealedError[] = [];
  // Match: /path/to/file.ts(12,34): error TS1234: message
  const pattern = /^(.+)\((\d+),(\d+)\):\s+(error|warning|suggestion)\s+(TS\d+):\s*(.+)$/;
  
  for (const line of output.split(/\r?\n/)) {
    const match = pattern.exec(line);
    if (!match) continue;
    
    const [, filePath, lineStr, colStr, severityStr, code, message] = match;
    const absolutePath = path.resolve(filePath);
    
    // Only include errors for the target file
    if (absolutePath !== targetFile) continue;
    
    errors.push({
      code,
      message: message.trim(),
      severity: mapTscSeverity(severityStr),
      filePath: absolutePath,
      line: parseInt(lineStr, 10),
      column: parseInt(colStr, 10)
    } satisfies RevealedError);
  }
  
  return errors;
}

/**
 * Execute TypeScript compiler and capture diagnostics for a specific file.
 * @param filePath - Absolute path to the TypeScript file
 * @param tsConfigPath - Absolute path to tsconfig.json
 * @returns Promise resolving to array of compilation errors
 */
async function compileFile(filePath: string, tsConfigPath: string): Promise<readonly RevealedError[]> {
  return new Promise((resolve, reject) => {
    const args = ["--noEmit", "--pretty", "false", "--project", tsConfigPath, filePath];
    const child = spawn("tsc", args, { stdio: ["ignore", "pipe", "pipe"] });
    
    let output = "";
    child.stdout.on("data", (data: Buffer) => { output += data.toString("utf-8"); });
    child.stderr.on("data", (data: Buffer) => { output += data.toString("utf-8"); });
    
    child.on("error", (err) => {
      if (err.message.includes("ENOENT")) {
        reject(new Error("TypeScript compiler (tsc) not found in PATH. Ensure TypeScript is installed."));
      } else {
        reject(new Error(`Failed to execute tsc: ${err.message}`));
      }
    });
    
    child.on("close", () => {
      // tsc exits with non-zero code when errors exist, which is expected
      resolve(parseTypeScriptOutput(output, filePath));
    });
  });
}

/**
 * Create a temporary copy of the file with the suppression comment neutralized.
 * Preserves line numbers by replacing comment content with spaces.
 * 
 * @param originalPath - Absolute path to source file
 * @param line - 1-based line number containing the suppression
 * @returns Absolute path to temporary file
 */
async function createNeutralizedCopy(originalPath: string, line: number): Promise<string> {
  const content = await fs.promises.readFile(originalPath, "utf-8");
  const lines = content.split(/\r?\n/);
  
  if (line < 1 || line > lines.length) {
    throw new RangeError(`Line number ${line} out of range (1-${lines.length}) in ${originalPath}`);
  }
  
  const index = line - 1;
  // Replace @ts-directives with spaces to preserve column positions
  lines[index] = lines[index].replace(/@ts-(ignore|nocheck|expect-error)/g, m => " ".repeat(m.length));
  
  const tempPath = path.join(os.tmpdir(), `ts-hunter-${Date.now()}-${path.basename(originalPath)}`);
  await fs.promises.writeFile(tempPath, lines.join("\n"), "utf-8");
  return tempPath;
}

/**
 * Reveal TypeScript errors hidden by a suppression comment by temporarily
 * removing the comment and running the TypeScript compiler.
 * 
 * @param location - The suppression location to analyze
 * @param tsConfigPath - Absolute or relative path to tsconfig.json
 * @returns SuppressionResult containing revealed errors
 * @throws {Error} If tsconfig or source file not found, or tsc unavailable
 * @throws {RangeError} If line number is invalid
 * @example
 * const result = await revealSuppressionErrors(location, "./tsconfig.json");
 * console.log(result.revealedErrors);
 */
export async function revealSuppressionErrors(
  location: SuppressionLocation,
  tsConfigPath: string
): Promise<SuppressionResult> {
  const absoluteConfig = path.resolve(tsConfigPath);
  if (!fs.existsSync(absoluteConfig)) {
    throw new Error(`TypeScript configuration not found: ${absoluteConfig}`);
  }
  
  if (!fs.existsSync(location.filePath)) {
    throw new Error(`Source file not found: ${location.filePath}`);
  }
  
  let tempFile: string | undefined;
  
  try {
    tempFile = await createNeutralizedCopy(location.filePath, location.line);
    const errors = await compileFile(tempFile, absoluteConfig);
    
    // Map errors back to original file path
    return {
      location,
      revealedErrors: errors.map(e => ({ ...e, filePath: location.filePath }))
    };
  } finally {
    if (tempFile) {
      await fs.promises.unlink(tempFile).catch(() => {});
    }
  }
}