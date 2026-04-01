import * as fs from "fs";
import * as path from "path";
import type { ScanOptions, SuppressionLocation, SuppressionKind } from "./types.ts";

const SUPPRESSION_PATTERN = /@(ts-nocheck|ts-ignore|ts-expect-error)\b/g;
const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);
const CONTEXT_WINDOW = 3;

/**
 * Convert a glob pattern to a regular expression.
 * Supports * (single level), ** (recursive), and ? (single char).
 */
function globToRegex(glob: string): RegExp {
  const normalized = glob.replace(/\\/g, "/");
  const escaped = normalized
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "{{GLOBSTAR}}")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]")
    .replace(/{{GLOBSTAR}}/g, ".*");
  return new RegExp(`^${escaped}$`);
}

/**
 * Recursively walk a directory, yielding absolute file paths.
 * Skips directories that cannot be accessed due to permissions.
 */
async function* walkDirectory(dirPath: string): AsyncGenerator<string> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  } catch (error) {
    const errnoError = error as NodeJS.ErrnoException;
    if (errnoError.code === "EACCES" || errnoError.code === "EPERM") {
      return;
    }
    throw error;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      yield* walkDirectory(fullPath);
    } else if (entry.isFile()) {
      yield fullPath;
    }
  }
}

/**
 * Extract suppression comments from file content.
 */
function extractSuppressions(
  filePath: string,
  content: string
): SuppressionLocation[] {
  const lines = content.split(/\r?\n/);
  const suppressions: SuppressionLocation[] = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    SUPPRESSION_PATTERN.lastIndex = 0;
    const match = SUPPRESSION_PATTERN.exec(line);

    if (!match) continue;

    const beforeMatch = line.slice(0, match.index);
    const afterMatch = line.slice(match.index);

    const isLineComment =
      beforeMatch.includes("//") && !beforeMatch.includes('"') && !beforeMatch.includes("'");
    const isBlockComment =
      beforeMatch.includes("/*") && afterMatch.includes("*/");

    if (!isLineComment && !isBlockComment) continue;

    const kind = match[1] as SuppressionKind;
    const column = match.index + 1;

    const contextStart = Math.max(0, lineIndex - CONTEXT_WINDOW);
    const contextEnd = Math.min(lines.length, lineIndex + CONTEXT_WINDOW + 1);
    const contextLines = Object.freeze(lines.slice(contextStart, contextEnd));

    suppressions.push({
      filePath,
      line: lineIndex + 1,
      column,
      rawComment: match[0],
      contextLines,
      kind,
    });
  }

  return suppressions;
}

/**
 * Scan source files for TypeScript suppression comments.
 * @param options - Configuration for the scan operation including glob patterns
 * @returns Array of suppression locations with surrounding context
 * @throws {Error} If the base path cannot be accessed or file reading fails unexpectedly
 * @example
 * const results = await scanProject({
 *   includePatterns: ["src/**/*.ts"],
 *   excludePatterns: ["**/*.d.ts", "node_modules"],
 *   maxFiles: 1000
 * });
 */
export async function scanProject(
  options: ScanOptions
): Promise<SuppressionLocation[]> {
  const {
    includePatterns,
    excludePatterns,
    tsConfigPath,
    maxFiles = Infinity,
  } = options;

  const basePath = tsConfigPath
    ? path.dirname(path.resolve(tsConfigPath))
    : process.cwd();

  const results: SuppressionLocation[] = [];
  const includeRegexes = includePatterns.map(globToRegex);
  const excludeRegexes = excludePatterns.map(globToRegex);

  const isIncluded = (relativePath: string): boolean => {
    const forwardPath = relativePath.replace(/\\/g, "/");
    if (excludeRegexes.some((re) => re.test(forwardPath))) return false;
    if (includeRegexes.length === 0) return true;
    return includeRegexes.some((re) => re.test(forwardPath));
  };

  let processedFiles = 0;

  for await (const filePath of walkDirectory(basePath)) {
    if (processedFiles >= maxFiles) break;

    const relativePath = path.relative(basePath, filePath);
    if (!isIncluded(relativePath)) continue;

    const ext = path.extname(filePath).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) continue;

    processedFiles++;

    try {
      const content = await fs.promises.readFile(filePath, "utf-8");
      const suppressions = extractSuppressions(filePath, content);
      results.push(...suppressions);
    } catch (error) {
      const errnoError = error as NodeJS.ErrnoException;
      if (errnoError.code === "EACCES" || errnoError.code === "EPERM") {
        continue;
      }
      if (errnoError.code === "ENOENT") {
        continue;
      }
      throw new Error(
        `Failed to process ${relativePath}: ${errnoError.message}`
      );
    }
  }

  return results;
}