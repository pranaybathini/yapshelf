import { describe, expect, it } from 'vitest';
import { mp4File, type VideoTrack } from '../../src/mp4';

const HOLDERS = ['moov', 'trak', 'mdia', 'minf', 'dinf', 'stbl'];

/** Every box in the file with where its content starts, by the names of the boxes around it. */
function boxesOf(file: Uint8Array, from = 0, to = file.length, path = ''): Map<string, { start: number; end: number }> {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const found = new Map<string, { start: number; end: number }>();
  for (let at = from; at < to; ) {
    const size = view.getUint32(at);
    const type = String.fromCharCode(...file.subarray(at + 4, at + 8));
    expect(size, `size of ${type}`).toBeGreaterThanOrEqual(8);
    expect(at + size, `end of ${type}`).toBeLessThanOrEqual(to);
    found.set(path + type, { start: at + 8, end: at + size });
    if (HOLDERS.includes(type)) for (const [name, box] of boxesOf(file, at + 8, at + size, `${path}${type}/`)) found.set(name, box);
    at += size;
  }
  return found;
}

const frame = (at: number, key: boolean, ...data: number[]) => ({ at, key, data: Uint8Array.from(data) });
const track = (more: Partial<VideoTrack> = {}): VideoTrack => ({
  width: 1920,
  height: 1080,
  frameRate: 30,
  setup: Uint8Array.from([1, 100, 0, 40]),
  frames: [frame(0, true, 1, 2, 3), frame(1, false, 4), frame(2, true, 5, 6)],
  ...more,
});

/** The numbers in a table, after its version and flags. */
function table(file: Uint8Array, name: string): number[] {
  const { start, end } = boxesOf(file).get(`moov/trak/mdia/minf/stbl/${name}`)!;
  const view = new DataView(file.buffer);
  return Array.from({ length: (end - start) / 4 - 1 }, (_, i) => view.getInt32(start + 4 + i * 4));
}

describe('an MP4 file', () => {
  it('says where each frame is, how long it lasts and where a player can start', () => {
    const file = mp4File(track());
    const boxes = boxesOf(file);
    // What a player needs comes first, so that a video can start before all of it has arrived.
    expect([...boxes.keys()].filter((name) => !name.includes('/'))).toEqual(['ftyp', 'moov', 'mdat']);
    const media = boxes.get('mdat')!;
    expect([...file.subarray(media.start, media.end)]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(table(file, 'stco')).toEqual([1, media.start]);
    expect(table(file, 'stsz')).toEqual([0, 3, 3, 1, 2]);
    expect(table(file, 'stsc')).toEqual([1, 1, 3, 1]);
    expect(table(file, 'stss')).toEqual([2, 1, 3]);
    const [entries, count, length] = table(file, 'stts');
    const { start } = boxes.get('moov/trak/mdia/mdhd')!;
    const view = new DataView(file.buffer);
    expect([entries, count]).toEqual([1, 3]);
    expect(view.getUint32(start + 12) / length!).toBe(30);
    expect(view.getUint32(start + 16)).toBe(3 * length!);
  });

  it('holds the size, the settings of the encoder and the colours', () => {
    const file = mp4File(track({ colour: { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt709', fullRange: false } }));
    const text = String.fromCharCode(...file);
    expect(text).toContain('avcC\x01\x64\x00\x28');
    expect(text).toContain('colrnclx\x00\x01\x00\x0d\x00\x01\x00');
    const { end } = boxesOf(file).get('moov/trak/tkhd')!;
    const view = new DataView(file.buffer);
    expect([view.getUint32(end - 8) / 65536, view.getUint32(end - 4) / 65536]).toEqual([1920, 1080]);
    // Without a guess when the encoder does not say.
    expect(String.fromCharCode(...mp4File(track()))).not.toContain('colr');
  });

  it('puts frames back in order when the encoder wrote a later one first', () => {
    expect(boxesOf(mp4File(track())).has('moov/trak/mdia/minf/stbl/ctts')).toBe(false);
    const file = mp4File(track({ frames: [frame(0, true, 1), frame(2, false, 3), frame(1, false, 2)] }));
    const [, , length] = table(file, 'stts');
    expect(table(file, 'ctts')).toEqual([3, 1, 0, 1, length, 1, -length!]);
  });
});
