/**
 * Knowledge extraction: turning a conversation into suggested decisions, questions, tasks,
 * learnings, solutions and references. Everything an extractor returns becomes a
 * `suggested` item that the user reviews; nothing is approved automatically.
 */
export type { ExtractedItem, ExtractionPlan, Extractor } from './types';
export { rulesExtractor, RULES_EXTRACTOR_INFO } from './rules';
export { createLlmExtractor, buildLlmPrompt, parseLlmOutput, type LlmExtractorOptions } from './llm';
export { planExtraction, type PlanOptions } from './plan';
