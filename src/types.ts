/**
 * @fileoverview Central type definitions for ts-nocheck-hunter.
 * Core data structures for detecting TypeScript suppression comments
 * and reporting underlying diagnostic errors.
 */

/** Classification of TypeScript suppression comment types. */
export enum SuppressionKind {
  /** File-level directive disabling all type checking. */
  TsNoCheck = 'ts-nocheck',
  /** Line-level directive disabling type checking for the next line. */
  TsIgnore = 'ts-ignore',
  /** Line-level directive expecting a type error on the next line (fails if no error). */
  TsExpectError = 'ts-expect-error'
}

/** Severity levels corresponding to TypeScript diagnostic categories. */
export enum DiagnosticSeverity {
  /** Critical type error preventing successful compilation. */
  Error = 'error',
  /** Non-critical warning about potential issues. */
  Warning = 'warning',
  /** Style or best practice recommendation. */
  Suggestion = 'suggestion',
  /** General informational message. */
  Message = 'message'
}

/** Precise location of a suppression comment within a source file. */
export interface SuppressionLocation {
  /** Absolute filesystem path to the containing file. */
  readonly filePath: string;
  /** 1-based line number where the comment appears. */
  readonly line: number;
  /** 1-based column offset where the comment begins. */
  readonly column: number;
  /** The exact comment text as it appears in source (e.g., "// @ts-ignore"). */
  readonly rawComment: string;
  /** Surrounding lines of code for context (typically 3 before, 3 after). */
  readonly contextLines: readonly string[];
  /** The classification of suppression directive. */
  readonly kind: SuppressionKind;
}

/** A TypeScript compiler diagnostic revealed when a suppression is removed. */
export interface RevealedError {
  /** TypeScript error code identifier (e.g., "TS2345", "TS7006"). */
  readonly code: string;
  /** Descriptive error message from the TypeScript compiler. */
  readonly message: string;
  /** Severity classification of this diagnostic. */
  readonly severity: DiagnosticSeverity;
  /** Absolute path to the file containing the error. */
  readonly filePath: string;
  /** 1-based line number where the error occurs. */
  readonly line: number;
  /** 1-based column where the error begins. */
  readonly column: number;
}

/** Complete analysis result for a single suppression comment. */
export interface SuppressionResult {
  /** Location metadata for the suppressed comment. */
  readonly location: SuppressionLocation;
  /** Array of errors that manifest when this suppression is removed. */
  readonly revealedErrors: readonly RevealedError[];
}

/** Configuration for scanning source files for suppression comments. */
export interface ScanOptions {
  /** Glob patterns identifying files to scan (e.g., ["src/**\/*.ts"]). */
  readonly includePatterns: readonly string[];
  /** Glob patterns identifying files or directories to exclude. */
  readonly excludePatterns: readonly string[];
  /** Path to the TypeScript configuration file (tsconfig.json). */
  readonly tsConfigPath?: string;
  /** Maximum number of files to process (safety limit for large repos). */
  readonly maxFiles?: number;
}

/** Available output formats for diagnostic reports. */
export enum ReportFormat {
  /** Structured JSON for programmatic consumption. */
  Json = 'json',
  /** Markdown document suitable for documentation or PRs. */
  Markdown = 'markdown',
  /** Plain text table for terminal viewing. */
  Text = 'text'
}

/** Configuration for generating suppression analysis reports. */
export interface ReportOptions {
  /** Desired output format. */
  readonly format: ReportFormat;
  /** Minimum severity threshold for inclusion (filters out lower severities). */
  readonly severityThreshold?: DiagnosticSeverity;
  /** Maximum number of suppression results to include in report. */
  readonly maxResults?: number;
  /** Whether to include surrounding code context in the output. */
  readonly includeContext?: boolean;
  /** Destination file path (writes to stdout if omitted). */
  readonly outputPath?: string;
}