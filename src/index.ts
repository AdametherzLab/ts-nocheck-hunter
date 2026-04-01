/**
 * Public API barrel for ts-nocheck-hunter.
 * Programmatically scan for and analyze TypeScript suppression comments.
 */

/**
 * Scan project for @ts-nocheck and @ts-ignore comments.
 * @param options - Scan configuration including target directory and file patterns
 * @returns Promise resolving to array of suppression locations with metadata
 * @example
 * const suppressions = await scanForSuppressions({ targetDir: './src' });
 */
export { scanProject as scanForSuppressions } from "./scanner.js";

/**
 * Reveal TypeScript errors hidden by specific suppression comments.
 * @param suppression - Location of the suppression to analyze
 * @param projectRoot - Root directory containing tsconfig.json
 * @returns Promise resolving to diagnostic information for that suppression
 * @example
 * const diagnostic = await revealErrors(suppression, './');
 */
export { revealSuppressionErrors as revealErrors } from "./error-reveal.js";

/**
 * Reveal all TypeScript errors hidden by all suppression comments in the project.
 * @param suppressions - Array of suppression locations to analyze
 * @param projectRoot - Root directory containing tsconfig.json
 * @returns Promise resolving to array of suppression results with diagnostics
 * @example
 * const allDiagnostics = await revealAllErrors(suppressions, './');
 */
export { revealSuppressionErrors as revealAllErrors } from "./error-reveal.js";

// Export all type definitions for library consumers
export type * from "./types.js";