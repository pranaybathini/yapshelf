import { expect, test } from '@playwright/test';

test.describe('web workspace', () => {
  test('loads demo data, keeps it across reloads, and removes it', async ({ page }) => {
    await page.goto('/app/');
    await expect(page.getByRole('heading', { name: 'Start your shelf' })).toBeVisible();

    await page.getByRole('button', { name: 'Load demo data' }).click();
    await expect(page.getByText('You are looking at demo data.')).toBeVisible();
    await expect(page.locator('.conv-list__row')).toHaveCount(11);
    await expect(page.getByText('Full workspace loads here', { exact: false })).toBeVisible();

    await page.reload();
    await expect(page.locator('.conv-list__row')).toHaveCount(11);

    await page.getByRole('button', { name: 'Remove demo data' }).click();
    await expect(page.getByRole('heading', { name: 'Start your shelf' })).toBeVisible();
    await expect(page.getByText('Demo data removed')).toBeVisible();
  });

  test('imports a Claude export chosen from disk', async ({ page }) => {
    await page.goto('/app/');
    const exportJson = JSON.stringify([
      {
        uuid: '7d7d7d7d-4b5a-4968-8778-695a4b3c2d1e',
        name: 'Imported in the browser',
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T10:05:00Z',
        chat_messages: [
          { uuid: 'a1', sender: 'human', text: 'Hello', created_at: '2026-12-01T10:00:00Z' },
          { uuid: 'a2', sender: 'assistant', text: 'Hi there', created_at: '2026-12-01T10:01:00Z' },
        ],
      },
    ]);
    await page.locator('input[type=file]').setInputFiles({ name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(exportJson) });
    await expect(page.getByText(/From the Claude export: 1 new/)).toBeVisible();
    await expect(page.locator('.conv-list__row')).toHaveCount(1);
  });
});
