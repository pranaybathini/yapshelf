/**
 * Demo library for the playground. All content is made up. Two real-shaped exports from
 * core's fixtures are imported through core's own importer, then a handful of hand-written
 * conversations, projects, knowledge and memory are added through the Repository.
 */
import type { Repository } from '@yapshelf/core/db';
import { importFromJson } from '@yapshelf/core/import/files';
import type { Conversation, Message } from '@yapshelf/core/schema';
import { chatgptExport, claudeExport } from '@yapshelf/core/testing/data';

const DAY = 86_400_000;

function conversation(
  provider: 'chatgpt' | 'claude',
  slug: string,
  title: string,
  daysAgo: number,
  turns: [Message['role'], string][],
): Conversation {
  const at = Date.now() - daysAgo * DAY;
  return {
    id: `${provider}:${slug}`,
    provider,
    sourceId: slug,
    kind: 'conversation',
    title,
    savedAt: at,
    updatedAt: at,
    capturedVia: 'backup',
    schemaVersion: 1,
    messages: turns.map(([role, content], i) => ({ id: `${slug}-${i}`, role, content })),
  };
}

const HANDWRITTEN: Conversation[] = [
  conversation('claude', 'demo-pricing', 'Pricing page for the reading app', 1, [
    ['user', 'We need a pricing page. Free tier plus one paid plan? Or two paid plans?'],
    [
      'assistant',
      'Start with **one paid plan**. Two plans split attention before you know what people value.\n\n' +
        '| Plan | Price | Includes |\n| --- | --- | --- |\n| Free | 0 | 200 saved conversations |\n| Shelf | 4 / month | Unlimited, folder sync, MCP |\n\n' +
        'Revisit after the first 500 paying users.',
    ],
    ['user', 'Agreed: one paid plan at 4 a month. What about annual?'],
    ['assistant', 'Offer annual at 40. Keep the copy plain: "Two months free" is enough.'],
  ]),
  conversation('chatgpt', 'demo-sync', 'Folder sync conflict rules', 3, [
    ['user', 'How should folder sync handle a conversation edited on two machines?'],
    [
      'assistant',
      'Use **last writer wins per conversation**, keyed by `updatedAt`, and keep the losing copy in an `inbox/conflicts` folder so nothing is lost.\n\n```ts\nconst winner = a.updatedAt >= b.updatedAt ? a : b;\n```',
    ],
    ['user', 'Open question: should deletions sync too?'],
    ['assistant', 'Only as tombstones that expire after 30 days. Otherwise a stale machine resurrects deleted items.'],
  ]),
  conversation('claude', 'demo-typography', 'Choosing a reading typeface', 6, [
    ['user', 'Serif or sans for long transcripts?'],
    [
      'assistant',
      'A serif for headings and a highly legible sans for body text works well on screens. Keep lines near **70 characters** and line height around 1.6.',
    ],
  ]),
  conversation('chatgpt', 'demo-lisbon', 'Three days in Lisbon', 12, [
    ['user', 'Plan three relaxed days in Lisbon in May.'],
    [
      'assistant',
      '1. **Alfama and the castle**, then fado in the evening.\n2. **Belém**: the monastery, the tower, pastéis.\n3. **Sintra** by train, back for dinner in Príncipe Real.\n\nBook Sintra tickets ahead; May is busy.',
    ],
  ]),
];

export async function seedDemo(repo: Repository): Promise<void> {
  const savedAt = Date.now() - 20 * DAY;
  await repo.save(
    [...importFromJson(chatgptExport, savedAt).conversations, ...importFromJson(claudeExport, savedAt).conversations, ...HANDWRITTEN],
    'import',
  );

  const product = await repo.createProject({ name: 'Reading app launch', description: 'Pricing, sync and typography for the first release.', color: 'moss' });
  const trip = await repo.createProject({ name: 'Lisbon in May', description: 'A slow long weekend.', color: 'clay' });
  await repo.assign(product.id, ['claude:demo-pricing', 'chatgpt:demo-sync', 'claude:demo-typography']);
  await repo.assign(trip.id, ['chatgpt:demo-lisbon']);

  await repo.setProjectMemory(product.id, 'Launch target: early spring.\n\n- One paid plan.\n- No account, no server.', 'user', 'First notes');
  await repo.setProjectMemory(
    product.id,
    'Launch target: early spring.\n\n- One paid plan at 4 a month, 40 a year.\n- No account, no server.\n- Body text in a sans, headings in a serif.',
    'user',
    'Pricing settled',
  );

  const twoPlans = await repo.createItem({ type: 'decision', title: 'Two paid plans', content: 'Offer a basic and a pro plan.', origin: 'user', projectId: product.id });
  const onePlan = await repo.highlight({
    conversationId: 'claude:demo-pricing',
    messageId: 'demo-pricing-2',
    type: 'decision',
    passage: 'one paid plan at 4 a month',
    projectId: product.id,
    comment: 'Agreed on the call.',
  });
  await repo.supersede(twoPlans.item.id, onePlan.item.id);
  await repo.highlight({ conversationId: 'chatgpt:demo-sync', messageId: 'demo-sync-1', type: 'idea', passage: 'last writer wins per conversation', projectId: product.id });
  await repo.highlight({ conversationId: 'chatgpt:demo-sync', messageId: 'demo-sync-2', type: 'question', projectId: product.id });
  await repo.highlight({ conversationId: 'chatgpt:demo-lisbon', messageId: 'demo-lisbon-1', type: 'note', passage: 'Book Sintra tickets ahead', projectId: trip.id });

  for (const [type, title, content] of [
    ['task', 'Write the pricing page copy', 'Plain copy, one plan, annual note.'],
    ['solution', 'Sync deletions as expiring tombstones', 'Tombstones expire after 30 days so a stale machine cannot resurrect deleted items.'],
    ['learning', 'Lines near 70 characters read best', 'Keep transcript lines near 70 characters with a 1.6 line height.'],
  ] as const) {
    await repo.createItem({ type, title, content, origin: 'extractor', projectId: product.id });
  }
}
