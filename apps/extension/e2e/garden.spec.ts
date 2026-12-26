import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, importFile, importResult, openSection, test } from './fixtures';

const sample = resolve(import.meta.dirname, '../../../docs/qa/fixtures/garden-demo.json');

type Spot = { x: number; y: number };

/** Opens the garden sample on the graph page, with everything already in its place. */
async function openGraph(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await importFile(page, sample);
  await expect(importResult(page, 'garden-demo.json')).toBeVisible();
  await openSection(page, 'Graph');
  const map = page.locator('.ys-graph__canvas');
  await settled(map);
  return map;
}

/** The notice about an earlier export stays for six seconds. It may not cover the button for that long. */
const CLEAR = { timeout: 3000 };

/** Saves what is on the page in one format, and reads the file. */
async function exportAs(page: Page, what: string, format: string) {
  await page.getByRole('button', { name: `Export ${what}` }).click();
  const dialog = page.getByRole('dialog', { name: `Export ${what}` });
  await dialog.getByRole('radio', { name: format, exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click(CLEAR)]);
  await expect(dialog).toHaveCount(0);
  return { name: download.suggestedFilename(), file: await readFile(await download.path()) };
}

/** Nothing moves on the map any more. */
const settled = (map: Locator) => expect(map).toHaveAttribute('data-settled', 'true', { timeout: 15_000 });

/** The middles of the dots a person sees, from a certain size. Greyed out dots, lines and names do not count. */
async function dots(map: Locator, radius = 3): Promise<Spot[]> {
  return map.evaluate((el, radius) => {
    const canvas = el as HTMLCanvasElement;
    const { width, height } = canvas;
    const ratio = width / canvas.clientWidth;
    const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    const strong = new Uint8Array(width * height);
    for (let i = 0; i < strong.length; i++) strong[i] = data[i * 4 + 3]! > 250 && data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]! < 500 ? 1 : 0;
    // A dot is solid for some way around its middle. Letters and lines are thinner than that.
    const reach = Math.round(radius * ratio);
    const around = Array.from({ length: (2 * reach + 1) ** 2 }, (_, i) => [(i % (2 * reach + 1)) - reach, Math.floor(i / (2 * reach + 1)) - reach]).filter(
      ([dx, dy]) => Math.hypot(dx!, dy!) <= reach,
    );
    const inside = new Uint8Array(width * height);
    for (let y = reach; y < height - reach; y++) {
      for (let x = reach; x < width - reach; x++) {
        if (strong[y * width + x] && around.every(([dx, dy]) => strong[(y + dy!) * width + x + dx!])) inside[y * width + x] = 1;
      }
    }
    const middles: { x: number; y: number }[] = [];
    for (let start = 0; start < inside.length; start++) {
      if (!inside[start]) continue;
      const queue = [start];
      inside[start] = 0;
      let [n, x, y] = [0, 0, 0];
      while (queue.length) {
        const at = queue.pop()!;
        n++;
        x += at % width;
        y += Math.floor(at / width);
        for (const next of [at - 1, at + 1, at - width, at + width, at - width - 1, at - width + 1, at + width - 1, at + width + 1]) {
          if (!inside[next]) continue;
          inside[next] = 0;
          queue.push(next);
        }
      }
      middles.push({ x: x / n / ratio, y: y / n / ratio });
    }
    return middles;
  }, radius);
}

/** Turns places on the map into places on the page. */
async function onPage(map: Locator) {
  const box = (await map.boundingBox())!;
  return ({ x, y }: Spot): [number, number] => [box.x + x, box.y + y];
}

const pointsAtDot = (map: Locator) => map.evaluate((el) => (el as HTMLElement).style.cursor === 'pointer');

/** Leaves only chats on the map, as only those can be linked and grouped. */
async function onlyChats(page: Page, map: Locator) {
  await page.getByText('Map filters').click();
  await page.getByRole('checkbox', { name: 'Projects' }).uncheck();
  await page.getByRole('checkbox', { name: 'Tags' }).uncheck();
  await settled(map);
}

test('garden sample shows every chat on the graph, by app too, and its word cloud navigates to search', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openGraph(page);
  await expect(page.getByRole('img', { name: /Map of 90 chats in 9 topics/ })).toBeVisible();
  await page.getByRole('button', { name: 'By provider' }).click();
  await expect(page.getByRole('img', { name: /Map of 90 chats in 7 providers/ })).toBeVisible();
  const providers = page.getByRole('region', { name: 'Providers' });
  await expect(providers.getByRole('button')).toHaveCount(7);
  await providers.getByRole('button', { name: /ChatGPT/ }).click();
  await expect(page.getByRole('region', { name: 'In this provider' }).getByRole('listitem')).toHaveCount(13);
  await openSection(page, 'Insights');
  const terms = page.getByRole('list', { name: 'Words by number of conversations' });
  await expect(terms.getByRole('link', { name: 'garden, 90 conversations' })).toBeVisible();
  await terms.getByRole('link', { name: 'orchard, 10 conversations' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search', exact: true })).toHaveValue('orchard');
});

test('the pointer finds each dot where the map draws it', async ({ openLibrary }) => {
  const page = await openLibrary();
  const map = await openGraph(page);
  const drawn = await dots(map);
  expect(drawn.length).toBeGreaterThan(80);
  const place = await onPage(map);
  let found = 0;
  for (const spot of drawn) {
    await page.mouse.move(...place(spot));
    if (await pointsAtDot(map)) found++;
  }
  expect(found).toBe(drawn.length);
});

test('selecting a dot keeps the map and greys out everything it is not connected to', async ({ openLibrary }) => {
  const page = await openLibrary();
  const map = await openGraph(page);
  await page.getByLabel('Find in graph').fill('Soil · estimates');
  await page.getByRole('region', { name: 'Matches' }).getByRole('button').first().click();
  const selected = page.getByRole('region', { name: 'Selected' });
  await expect(selected.getByRole('heading', { name: 'Soil · estimates' })).toBeVisible();
  const links = await selected.getByRole('listitem').count();
  expect(links).toBeGreaterThan(2);
  await expect.poll(async () => (await dots(map)).length).toBe(links + 1);

  // Let go, and the whole map is back.
  await page.keyboard.press('Escape');
  await expect(selected).toBeHidden();
  await expect.poll(async () => (await dots(map)).length).toBeGreaterThan(80);
});

test('a dragged dot takes its neighbours along', async ({ openLibrary }) => {
  const page = await openLibrary();
  const map = await openGraph(page);
  const place = await onPage(map);
  const before = await dots(map);
  // The highest dot belongs to the topic that is linked to nothing else.
  const top = before.reduce((a, b) => (b.y < a.y ? b : a));
  await page.mouse.move(...place(top));
  await page.mouse.down();
  await page.mouse.move(...place({ x: top.x - 60, y: top.y + 30 }), { steps: 8 });
  await page.mouse.move(...place({ x: top.x - 180, y: top.y + 30 }), { steps: 8 });
  await expect.poll(async () => {
    const now = await dots(map);
    return now.filter((d) => Math.hypot(d.x - top.x + 180, d.y - top.y - 30) < 90).length;
  }).toBeGreaterThan(4);
  await page.mouse.up();
  await expect(page.getByRole('region', { name: 'Selected' })).toHaveCount(0);
});

test('chats are linked and grouped on the map, and both are still there after a reload', async ({ openLibrary }) => {
  const page = await openLibrary();
  const map = await openGraph(page);
  await onlyChats(page, map);
  await page.getByLabel('Find in graph').fill('Soil · estimates');
  await page.getByRole('region', { name: 'Matches' }).getByRole('button').first().click();
  const selected = page.getByRole('region', { name: 'Selected' });
  await selected.getByRole('button', { name: 'Link to a chat' }).click();
  await settled(map);
  let place = await onPage(map);
  const top = (await dots(map)).reduce((a, b) => (b.y < a.y ? b : a));
  await page.mouse.click(...place(top));
  await expect(selected.getByRole('link', { name: /Linked by you/ })).toHaveCount(1);
  await expect(selected.getByRole('heading', { name: 'Soil · estimates' })).toBeVisible();
  await page.keyboard.press('Escape');
  await settled(map);

  await page.getByRole('button', { name: 'Pick chats' }).click();
  place = await onPage(map);
  const spots = await dots(map);
  const first = spots.reduce((a, b) => (b.y < a.y ? b : a));
  await page.keyboard.down('Shift');
  await page.mouse.move(...place({ x: first.x - 90, y: first.y - 20 }));
  await page.mouse.down();
  await page.mouse.move(...place({ x: first.x + 90, y: first.y + 90 }), { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const heading = page.getByRole('region', { name: 'Picked' }).getByRole('heading');
  await expect(heading).toHaveText(/^\d+ chats picked$/);
  const picked = parseInt(await heading.innerText());
  await page.getByLabel('Group name').fill('Weekend plans');
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  const group = page.getByRole('region', { name: 'Your groups' }).getByRole('button', { name: /Weekend plans/ });
  await expect(group).toContainText(String(picked));

  await page.reload();
  await expect(group).toContainText(String(picked));
  await page.getByLabel('Find in graph').fill('Soil · estimates');
  await page.getByRole('region', { name: 'Matches' }).getByRole('button').first().click();
  await expect(selected.getByRole('link', { name: /Linked by you/ })).toHaveCount(1);
});

test('the chats form a word, and the picture can be saved', async ({ openLibrary }) => {
  const page = await openLibrary();
  const map = await openGraph(page);
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByLabel('Write a word').fill('HI');
  await page.getByRole('button', { name: 'Write', exact: true }).click();
  const mode = page.getByRole('status', { name: 'Map mode' });
  await expect(mode).toContainText('“HI”');
  await settled(map);
  // Two letters: dots on the left, dots on the right, and the I has no width to speak of.
  const spots = await dots(map);
  expect(spots.length).toBeGreaterThan(80);
  const [left, right] = [Math.min(...spots.map((s) => s.x)), Math.max(...spots.map((s) => s.x))];
  const columns = Array.from({ length: 12 }, (_, i) => spots.filter((s) => Math.min(11, Math.floor(((s.x - left) / (right - left)) * 12)) === i).length);
  expect(columns.some((n, i) => i > 6 && i < 11 && n === 0)).toBe(true);

  const { name, file } = await exportAs(page, 'graph', 'PNG');
  expect(name).toBe('yapshelf-hi.png');
  expect(file.subarray(1, 4).toString()).toBe('PNG');
  expect(file.readUInt32BE(16)).toBeGreaterThan(1200);

  await mode.getByRole('button', { name: 'Back to the graph' }).click();
  await expect(page.getByRole('checkbox', { name: 'Lines' })).toHaveCount(0);
});

test('exports the graph as a picture and as diagrams that other programs can open', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openGraph(page);
  const png = await exportAs(page, 'graph', 'PNG');
  expect(png.name).toBe('yapshelf-graph.png');
  expect(png.file.readUInt32BE(16)).toBeGreaterThan(2000);

  // The browser itself reads the files here, as another program would.
  const svg = await exportAs(page, 'graph', 'SVG');
  const picture = await page.evaluate((text) => {
    const svg = new DOMParser().parseFromString(text, 'image/svg+xml');
    const count = (selector: string) => svg.querySelectorAll(selector).length;
    return { broken: count('parsererror'), chats: count('circle'), links: count('line'), outside: count('image, use, script, foreignObject, a') };
  }, svg.file.toString());
  expect(picture).toEqual({ broken: 0, chats: 90, links: 363, outside: 0 });

  const drawio = await exportAs(page, 'graph', 'draw.io');
  const cells = await page.evaluate((text) => {
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    const boxes = new Set([...xml.querySelectorAll('mxCell[vertex]')].map((c) => c.id));
    const lines = [...xml.querySelectorAll('mxCell[edge]')];
    return { boxes: boxes.size, lines: lines.length, loose: lines.filter((l) => !boxes.has(l.getAttribute('source')!) || !boxes.has(l.getAttribute('target')!)).length };
  }, drawio.file.toString());
  expect(cells).toEqual({ boxes: 108, lines: 363, loose: 0 });

  const canvas = JSON.parse((await exportAs(page, 'graph', 'Obsidian Canvas')).file.toString());
  expect([canvas.nodes.length, canvas.edges.length]).toEqual([108, 363]);
  const board = JSON.parse((await exportAs(page, 'graph', 'Excalidraw')).file.toString());
  expect(board.elements.filter((e: { type: string }) => e.type === 'arrow')).toHaveLength(363);
});

test('exports the history as a video that plays', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openGraph(page);
  const { name, file } = await exportAs(page, 'graph', 'MP4');
  expect(name).toBe('yapshelf-graph.mp4');
  const video = await page.evaluate(async (data) => {
    const video = document.createElement('video');
    const heard = (event: string) => new Promise((resolve, reject) => (video.addEventListener(event, resolve, { once: true }), video.addEventListener('error', () => reject(new Error(video.error?.message)), { once: true })));
    video.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'video/mp4' }));
    await heard('loadeddata');
    const canvas = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight });
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    /** Pixels in the colour of a topic at some moment. */
    const colour = async (second: number) => {
      video.currentTime = second;
      await heard('seeked');
      ctx.drawImage(video, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (Math.max(data[i]!, data[i + 1]!, data[i + 2]!) - Math.min(data[i]!, data[i + 1]!, data[i + 2]!) > 70) count++;
      return count;
    };
    return { size: [video.videoWidth, video.videoHeight], seconds: video.duration, early: await colour(0.5), half: await colour(4.5), end: await colour(11) };
  }, file.toString('base64'));
  expect(video.size).toEqual([1920, 1080]);
  expect(video.seconds).toBeCloseTo(11.3, 1);
  expect(video.early).toBeGreaterThan(100);
  expect(video.half).toBeGreaterThan(video.early * 3);
  expect(video.end).toBeGreaterThan(video.half);
});

test('draws the graph once per frame while the history plays', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openGraph(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openSection(page, 'Home');
  await openSection(page, 'Graph');
  await page.evaluate(() => {
    const ask = window.requestAnimationFrame.bind(window);
    const drawn = new Map<number, number>();
    Object.assign(window, { drawn });
    window.requestAnimationFrame = (run) =>
      ask((now) => {
        drawn.set(now, (drawn.get(now) ?? 0) + 1);
        run(now);
      });
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  // Names of topics fade in meanwhile, which also asks for a new frame.
  await expect(page.getByRole('status', { name: 'Map mode' })).toContainText('July 2026');
  const most = await page.evaluate(() => Math.max(...(window as unknown as { drawn: Map<number, number> }).drawn.values()));
  expect(most).toBeLessThanOrEqual(2);
});

test('offers the video while the history plays, and closing the window cancels it', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openGraph(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // The page asks for the setting when it opens.
  await openSection(page, 'Home');
  await openSection(page, 'Graph');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Map mode' })).toContainText('2026');
  await page.getByRole('button', { name: 'Export graph' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export graph' });
  await expect(dialog.getByRole('radio', { name: 'MP4' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Pause' }).click();
  await expect(dialog.getByRole('button', { name: 'Play' })).toBeVisible();

  const files: string[] = [];
  page.on('download', (download) => files.push(download.suggestedFilename()));
  await dialog.getByRole('button', { name: 'Download' }).click();
  await expect(dialog.getByRole('button', { name: /Making the video: [1-9]/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // A picture after it shows that nothing is left of the video.
  expect((await exportAs(page, 'graph', 'PNG')).name).toBe('yapshelf-graph.png');
  expect(files).toEqual(['yapshelf-graph.png']);
});

test('exports only the topic you opened, and the numbers behind a chart', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openGraph(page);
  await page.getByRole('region', { name: 'Topics' }).getByRole('button', { name: /^Orchard/ }).click();
  const topic = await exportAs(page, 'graph', 'CSV');
  const rows = topic.file.toString().trim().split('\r\n');
  expect(rows.length).toBeGreaterThan(10);
  for (const row of rows.slice(1)) expect(row).toMatch(/orchard/i);

  await page.getByRole('group', { name: 'Type of graph' }).getByRole('button', { name: 'Heatmap' }).click();
  const heat = await exportAs(page, 'heatmap', 'CSV');
  const numbers = heat.file.toString().split('\r\n').slice(1).flatMap((row) => row.split(',')).filter((cell) => /^\d+$/.test(cell));
  expect(numbers.reduce((sum, n) => sum + Number(n), 0)).toBe(90);

  await openSection(page, 'Studio');
  const bars = await exportAs(page, 'timeline', 'PNG');
  expect(bars.name).toMatch(/^yapshelf-(timeline-by-\w+|calendar-\d+)\.png$/);
  expect(bars.file.subarray(1, 4).toString()).toBe('PNG');
});

test('the fade under the chat list never hides a row', async ({ openLibrary }) => {
  const page = await openLibrary();
  await importFile(page, sample);
  await openSection(page, 'Library');
  const list = page.locator('.ys-library__list');
  await expect(list.getByRole('option').first()).toBeVisible();
  // Room under the list would lift the fade and leave a cut row below it.
  expect(await list.evaluate((el) => getComputedStyle(el).paddingBottom)).toBe('0px');
  // Rows are drawn as they scroll into view, so go to the end until the oldest chat is there.
  const oldest = list.locator('[role="option"][aria-posinset="90"]');
  await expect(async () => {
    await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(oldest).toBeVisible({ timeout: 500 });
  }).toPass();
  const room = await oldest.evaluate((row) => {
    const el = row.closest('.ys-library__list')!;
    const fade = parseFloat(getComputedStyle(el, '::after').height);
    return el.getBoundingClientRect().bottom - fade - row.getBoundingClientRect().bottom;
  });
  expect(room).toBeGreaterThanOrEqual(-1);
});

test('the timeline puts every chat at its date in the row of its topic, and a click opens it', async ({ openLibrary }) => {
  const page = await openLibrary();
  const map = await openGraph(page);
  await page.getByRole('group', { name: 'Type of graph' }).getByRole('button', { name: 'Timeline' }).click();
  await expect(page.getByRole('img', { name: /Timeline of 90 chats/ })).toBeVisible();
  await settled(map);
  // Right of the names of the rows, and under the dates.
  const chatsShown = async () => (await dots(map, 2)).filter((d) => d.x > 170 && d.y > 34);
  const spots = await chatsShown();
  expect(spots.length).toBeGreaterThan(80);
  // In the sample one topic follows the other, so the rows go down as time goes on.
  const [left, right] = [spots.filter((d) => d.x < 300), spots.filter((d) => d.x > 560)];
  expect(Math.max(...left.map((d) => d.y))).toBeLessThan(Math.min(...right.map((d) => d.y)));
  const at = await onPage(map);
  await page.mouse.click(...at(spots[40]!));
  const selected = page.getByRole('region', { name: 'Selected' });
  await expect(selected.getByRole('heading').first()).toBeVisible();
  await expect.poll(async () => (await chatsShown()).length).toBeLessThan(20);
  await page.reload();
  await expect(page.getByRole('img', { name: /Timeline of 90 chats/ })).toBeVisible();
});

test('the heatmap counts every chat once, and Studio shows only the weeks you drag over', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openGraph(page);
  await page.getByRole('group', { name: 'Type of graph' }).getByRole('button', { name: 'Heatmap' }).click();
  const numbers = page.getByRole('table').getByRole('button');
  expect((await numbers.allInnerTexts()).reduce((sum, n) => sum + Number(n), 0)).toBe(90);
  const first = Number(await numbers.first().innerText());
  await numbers.first().click();
  await expect(page.getByRole('region', { name: 'In this list' }).getByRole('listitem')).toHaveCount(first);

  await openSection(page, 'Studio');
  await page.getByRole('group', { name: 'Type of chart' }).getByRole('button', { name: 'Weeks' }).click();
  const bars = page.getByRole('group', { name: 'Chart', exact: true }).getByRole('button');
  const [from, to] = [(await bars.nth(4).boundingBox())!, (await bars.nth(6).boundingBox())!];
  await page.mouse.move(from.x + from.width / 2, from.y + 40);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(bars.and(page.locator('[aria-pressed="true"]'))).toHaveCount(3);
  await expect(page.getByText('21 chats', { exact: true })).toBeVisible();
  await expect(page.locator('.ys-chronicle a')).toHaveCount(21);
});
