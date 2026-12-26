import { createLlmExtractor, rulesExtractor } from '@yapshelf/core/knowledge/extract';

interface LocalModel {
  availability(): Promise<string>;
  create(options: { initialPrompts: { role: 'system'; content: string }[]; signal?: AbortSignal }): Promise<{
    prompt(input: string, options: { signal?: AbortSignal }): Promise<string>;
    destroy(): void;
  }>;
}
const model = () => (globalThis as { LanguageModel?: LocalModel }).LanguageModel;
export const modelKey = 'yapshelf.useInstalledModel';
export function modelEnabled() {
  try {
    return localStorage.getItem(modelKey) === 'yes';
  } catch {
    return false;
  }
}
export async function installed() {
  try {
    return (await model()?.availability()) === 'available';
  } catch {
    return false;
  }
}

export async function complete({ system, user, signal }: { system: string; user: string; signal?: AbortSignal }) {
  const api = model();
  if (!api || !modelEnabled() || !(await installed())) throw new Error('Enable an installed on-device model in Settings.');
  const session = await api.create({ initialPrompts: [{ role: 'system', content: system }], signal });
  try {
    signal?.throwIfAborted();
    return await session.prompt(user, { signal });
  } finally {
    session.destroy();
  }
}

export function selectedExtractor(useModel: boolean) {
  return useModel ? createLlmExtractor({ provider: 'browser', model: 'LanguageModel', maxInputChars: 12000, complete }) : rulesExtractor;
}
