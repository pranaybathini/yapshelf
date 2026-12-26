import { test, expect } from './fixtures';

test('the popup and the library lead to support, GitHub and the blog', async ({ context, extensionId, openLibrary }) => {
  await context.route(/^https:\/\//, (route) => route.fulfill({ contentType: 'text/html', body: '<title>Outside</title>' }));
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const library = await openLibrary();
  for (const page of [popup, library]) {
    const links = page.getByRole('list', { name: 'YapShelf on the web' });
    for (const [name, url] of [
      ['Support', 'https://yapshelf.pranaybathini.com/support/'],
      ['GitHub', 'https://github.com/pranaybathini/yapshelf'],
      ['Blog', 'https://yapshelf.pranaybathini.com/blog/'],
    ] as const) {
      const opened = context.waitForEvent('page');
      await links.getByRole('link', { name, exact: true }).click();
      const tab = await opened;
      await expect(tab).toHaveURL(url);
      await tab.close();
    }
  }
});

test('the links stay inside the sidebar in a short window', async ({ openLibrary }) => {
  const library = await openLibrary();
  for (const [height, scrolls] of [
    [860, false],
    [760, false],
    [600, true],
  ] as const) {
    await library.setViewportSize({ width: 1280, height });
    const sidebar = library.getByRole('navigation', { name: 'Workspace' });
    const blog = library.getByRole('list', { name: 'YapShelf on the web' }).getByRole('link', { name: 'Blog' });
    if (scrolls) await blog.scrollIntoViewIfNeeded();
    await expect(blog).toBeInViewport({ ratio: 1 });
    const [inner, outer] = [await blog.boundingBox(), await sidebar.boundingBox()];
    expect(inner!.y + inner!.height).toBeLessThanOrEqual(outer!.y + outer!.height);
  }
});
