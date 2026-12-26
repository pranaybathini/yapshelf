import { backupReminder, PREF_KEYS, readPrefs, readReplaceIncoming, recordBackup, setInlineHighlighter, type StorageArea } from '../../src/ui/prefs';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 13);

function memoryArea(initial: Record<string, unknown> = {}): StorageArea & { data: Record<string, unknown> } {
  const data = { ...initial };
  return {
    data,
    get: async (keys) => Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, data[k]])),
    set: async (items) => {
      Object.assign(data, items);
    },
  };
}

describe('backup reminder', () => {
  it('stays quiet for small libraries', () => {
    expect(backupReminder(19, undefined, NOW)).toBeNull();
    expect(backupReminder(0, NOW - 100 * DAY, NOW)).toBeNull();
  });

  it('reminds at 20 conversations when there was never a backup', () => {
    expect(backupReminder(20, undefined, NOW)).toEqual({ daysSince: null });
  });

  it('reminds only after 14 days', () => {
    expect(backupReminder(50, NOW - 14 * DAY, NOW)).toBeNull();
    expect(backupReminder(50, NOW - 14 * DAY - 1, NOW)).toEqual({ daysSince: 14 });
    expect(backupReminder(50, NOW - 40 * DAY, NOW)).toEqual({ daysSince: 40 });
  });
});

describe('preferences in chrome.storage.local', () => {
  it('has safe defaults and ignores junk values', async () => {
    expect(await readPrefs(memoryArea())).toEqual({ lastBackupAt: undefined, promptLauncher: true, inlineHighlighter: true });
    expect(await readPrefs(memoryArea({ [PREF_KEYS.lastBackupAt]: 'yesterday', [PREF_KEYS.inlineHighlighter]: 'no' }))).toEqual({
      lastBackupAt: undefined,
      promptLauncher: true, inlineHighlighter: true,
    });
  });

  it('records backups and the highlight button setting', async () => {
    const area = memoryArea();
    await recordBackup(area, NOW);
    await setInlineHighlighter(area, false);
    await area.set({[PREF_KEYS.promptLauncher]:false});
    expect(await readPrefs(area)).toEqual({ lastBackupAt: NOW, inlineHighlighter: false, promptLauncher:false });
  });
});

it('replaces a saved copy only after the person turned that on', async () => {
  const stored = (value?: unknown): StorageArea => ({ get: async () => ({ 'ys.replaceIncoming': value }), set: async () => {} });
  expect(await readReplaceIncoming(stored())).toBe(false);
  expect(await readReplaceIncoming(stored(false))).toBe(false);
  expect(await readReplaceIncoming(stored(true))).toBe(true);
});
