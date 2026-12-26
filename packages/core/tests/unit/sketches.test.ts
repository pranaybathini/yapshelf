import Dexie from 'dexie';
import { Repository, YapShelfDB } from '../../src/db';
import { exportAllZip } from '../../src/export';
import { importFromBytes, makeBackup } from '../../src/import/files';
import { readSafetyCopy, safetyNameFor } from '../../src/safety-copy';
import { emptyScene, openScene, sketchText, sketchArrows } from '../../src/sketches';
import { emptySnapshot, validateExtras } from '../../src/snapshot';

let n = 0;
const named = () => `sketches-${Date.now()}-${n++}`;
function freshRepo(): Repository {
  let t = 1_000;
  return new Repository(new YapShelfDB(named()), () => (t += 10));
}
const sceneWith = (...texts: string[]) =>
  JSON.stringify({ type: 'excalidraw', version: 2, elements: texts.map((text, i) => ({ id: `t${i}`, type: 'text', text })), appState: {}, files: {} });

it('adds the table for diagrams to a version 8 library, keeps what is in it and takes a safety copy first', async () => {
  const name = named();
  const old = new Dexie(name);
  old.version(8).stores({ conversations: 'id', items: 'id', projects: 'id', prompts: 'id' });
  await old.table('projects').add({ id: 'project-1', name: 'Garden', createdAt: 1, updatedAt: 1 });
  old.close();
  const repo = new Repository(new YapShelfDB(name));
  expect(await repo.listSketches()).toEqual([]);
  expect(repo.database.verno).toBe(9);
  expect((await repo.getProject('project-1'))!.name).toBe('Garden');
  const copy = await readSafetyCopy(safetyNameFor(name));
  expect(copy).toMatchObject({ fromVersion: 8 });
});

it('keeps, renames and deletes a diagram', async () => {
  const repo = freshRepo();
  const made = await repo.createSketch({ title: '  Watering plan ' });
  expect(made).toMatchObject({ title: 'Watering plan', scene: emptyScene() });
  const saved = await repo.updateSketch(made.id, { scene: sceneWith('Well'), thumb: 'data:image/webp;base64,AAAA' });
  expect(saved.updatedAt).toBeGreaterThan(made.updatedAt);
  expect(await repo.updateSketch(made.id, { title: ' ' })).toMatchObject({ title: 'Untitled diagram' });
  await expect(repo.updateSketch(made.id, { scene: 'not json' })).rejects.toThrow(/diagram/i);
  await expect(repo.updateSketch(made.id, { thumb: 'https://example.com/a.png' })).rejects.toThrow();
  await expect(repo.updateSketch('missing-one', { title: 'x' })).rejects.toThrow(/no longer/);
  await repo.deleteSketch(made.id);
  expect(await repo.listSketches()).toEqual([]);
});

it('goes into a backup and comes back, and the newer copy wins', async () => {
  const repo = freshRepo();
  const { id } = await repo.createSketch({ title: 'Plan', scene: sceneWith('Shed') });
  const zip = importFromBytes(exportAllZip(await repo.snapshot()), 'yapshelf-export.zip');
  const other = freshRepo();
  await other.mergeExtras(zip.extras!);
  expect((await other.listSketches()).map((s) => [s.id, s.title])).toEqual([[id, 'Plan']]);
  const [older] = await other.listSketches();
  await other.database.sketches.put({ ...older!, title: 'Newer here', updatedAt: older!.updatedAt + 5 });
  await other.mergeExtras(zip.extras!);
  expect((await other.listSketches())[0]!.title).toBe('Newer here');
  await other.clear();
  expect(await other.listSketches()).toEqual([]);
});

it('drops a damaged diagram of a backup and counts it', () => {
  const good = { id: 'sketch-0001', title: 'Fine', scene: sceneWith(), createdAt: 1, updatedAt: 1 };
  const { extras, skipped } = validateExtras({ ...emptySnapshot(), sketches: [good, { ...good, scene: '{"elements":4}' }, { ...good, id: 'x' }] });
  expect(extras.sketches).toEqual([good]);
  expect(skipped).toBe(2);
  expect(makeBackup(emptySnapshot()).sketches).toEqual([]);
});

it('reads the words of a diagram, without what was deleted', () => {
  const scene = JSON.stringify({
    elements: [
      { type: 'text', text: 'Rain\nbarrel' },
      { type: 'text', text: 'gone', isDeleted: true },
      { type: 'frame', name: 'North bed' },
      { type: 'rectangle' },
      null,
    ],
  });
  expect(sketchText(scene)).toBe('Rain barrel\nNorth bed');
  expect(sketchText('broken')).toBe('');
});

it('opens a file from someone else without anything that reaches the internet', () => {
  const picture = 'data:image/png;base64,AAAA';
  const open = openScene(
    JSON.stringify({
      elements: [
        { id: 'a', type: 'rectangle', link: 'https://example.com/plan' },
        { id: 'b', type: 'text', text: 'Shed', link: 'javascript:alert(1)' },
        { id: 'c', type: 'iframe', customData: { generationData: { html: '<script>1</script>' } } },
        { id: 'd', type: 'embeddable', link: 'https://www.youtube.com/watch?v=1' },
        { id: 'e', type: 'image', fileId: 'one' },
        null,
        'x',
      ],
      appState: { viewBackgroundColor: '#fdf8f6', openDialog: { name: 'help' }, collaborators: {} },
      files: { one: { id: 'one', mimeType: 'image/png', dataURL: picture }, two: { id: 'two', dataURL: 'https://example.com/track.png' }, three: null },
    }),
  );
  expect(open.elements).toEqual([
    { id: 'a', type: 'rectangle', link: 'https://example.com/plan' },
    { id: 'b', type: 'text', text: 'Shed', link: null },
    { id: 'e', type: 'image', fileId: 'one', link: null },
  ]);
  expect(open.background).toBe('#fdf8f6');
  expect(open.files).toEqual({ one: { id: 'one', mimeType: 'image/png', dataURL: picture } });
  expect(openScene('nothing')).toEqual({ elements: [], files: {} });
  expect(openScene(JSON.stringify({ elements: [], appState: { viewBackgroundColor: 'url(https://example.com)' } })).background).toBeUndefined();
});

describe('sketchArrows', () => {
  const box = (id: string, text: string) => [{ id, type: 'rectangle' }, { id: `${id}-t`, type: 'text', containerId: id, text }];
  const arrow = (id: string, from?: string, to?: string, more = {}) => ({ id, type: 'arrow', startBinding: from && { elementId: from }, endBinding: to && { elementId: to }, ...more });
  const drawn = (elements: unknown[]) => sketchArrows(JSON.stringify({ elements }));

  it('says which shapes an arrow joins, with the words on it', () => {
    const shapes = [...box('a', 'Mains\nvalve'), ...box('b', 'Softener'), { id: 'c', type: 'text', text: 'Deep sink' }, { id: 'l', type: 'text', containerId: 'one', text: 'soft water' }];
    expect(drawn([...shapes, arrow('one', 'a', 'b'), arrow('two', 'b', 'c')])).toEqual([
      { from: 'Mains valve', to: 'Softener', label: 'soft water' },
      { from: 'Softener', to: 'Deep sink' },
    ]);
  });

  it('leaves out loose arrows, deleted ones and shapes without a name', () => {
    const shapes = [...box('a', 'One'), ...box('b', 'Two'), { id: 'blank', type: 'ellipse' }, { type: 'text', text: 'Nameless' }];
    expect(drawn([...shapes, arrow('1', 'a'), arrow('2', 'a', 'blank'), arrow('3', 'a', 'b', { isDeleted: true }), arrow('4', 'a', 'gone'), null, { type: 'arrow', startBinding: 7 }])).toEqual([]);
    expect(sketchArrows('not a diagram')).toEqual([]);
  });
});
