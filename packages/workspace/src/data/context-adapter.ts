/** Context packages for the project page (core's buildContextPackage). */
import { buildContextPackage, type ContextPackageOptions } from '@yapshelf/core/context';

export type { ContextPackage, ContextPackageOptions } from '@yapshelf/core/context';
export const buildContext = buildContextPackage;
export const CONTEXT_ADAPTER: 'core' | 'fallback' = 'core';
/** Transcript modes the active implementation supports. */
export const CONTEXT_TRANSCRIPT_MODES: readonly NonNullable<ContextPackageOptions['transcripts']>[] = ['none', 'excerpts', 'full'];
