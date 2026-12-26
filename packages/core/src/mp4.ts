/**
 * Puts the frames of a video encoder in an MP4 file (ISO 14496-12): one H.264 track without sound, which phones,
 * browsers and slides can play. An MP4 is a list of boxes, each with its size, a name of four letters and its content.
 */
export interface VideoTrack {
  width: number;
  height: number;
  /** Frames per second. */
  frameRate: number;
  /** What a player must know before the first frame. The encoder gives it as `description`. */
  setup: Uint8Array;
  /** How to read the colours, if the encoder says so. */
  colour?: VideoColorSpaceInit;
  /** In the order of the encoder. */
  frames: VideoFrameData[];
}

export interface VideoFrameData {
  data: Uint8Array;
  /** A player can start here. */
  key: boolean;
  /** Its number in the video. An encoder may write a later frame first. */
  at: number;
}

const bytes = (size: 1 | 2 | 4) => (...values: number[]) => {
  const out = new Uint8Array(values.length * size);
  const view = new DataView(out.buffer);
  values.forEach((value, i) => {
    if (size === 1) view.setUint8(i, value);
    else if (size === 2) view.setUint16(i * 2, value);
    else view.setUint32(i * 4, value);
  });
  return out;
};
const [u8, u16, u32] = [bytes(1), bytes(2), bytes(4)];
const letters = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

function join(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const box = (name: string, ...content: Uint8Array[]) => {
  const inside = join(content);
  return join([u32(inside.length + 8), letters(name), inside]);
};
/** A box that starts with its version and flags. */
const table = (name: string, flags: number, ...content: Uint8Array[]) => box(name, u32(flags), ...content);

/** No turning, no moving. */
const UPRIGHT = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
/** Parts of a frame, so that times are whole numbers. */
const TICKS = 1000;
const NO_LANGUAGE = 0x55c4;

/** The numbers that ISO 23091-2 gives to these names. */
const PRIMARIES: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 };
const TRANSFER: Record<string, number> = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13 };
const MATRIX: Record<string, number> = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };

function colourBox(colour: VideoColorSpaceInit | undefined): Uint8Array[] {
  const numbers = [PRIMARIES[colour?.primaries ?? ''], TRANSFER[colour?.transfer ?? ''], MATRIX[colour?.matrix ?? '']];
  if (numbers.some((number) => number === undefined)) return [];
  return [box('colr', letters('nclx'), u16(...(numbers as number[])), u8(colour!.fullRange ? 0x80 : 0))];
}

/** How the frames are written: H.264 of this size. */
function sampleEntry({ width, height, setup, colour }: VideoTrack): Uint8Array {
  const reserved = new Uint8Array(6);
  const perInch = 72 * 0x10000;
  return box(
    'avc1',
    reserved,
    u16(1, 0, 0),
    u32(0, 0, 0),
    u16(width, height),
    u32(perInch, perInch, 0),
    u16(1),
    new Uint8Array(32),
    u16(24, 0xffff),
    box('avcC', setup),
    ...colourBox(colour),
  );
}

/** Which frame is where in the file, and when it is shown. All frames stand in one row from `start`. */
function sampleTables(track: VideoTrack, start: number): Uint8Array {
  const { frames } = track;
  const late = frames.map((frame, i) => (frame.at - i) * TICKS);
  const keys = frames.flatMap((frame, i) => (frame.key ? [i + 1] : []));
  return box(
    'stbl',
    table('stsd', 0, u32(1), sampleEntry(track)),
    table('stts', 0, u32(1, frames.length, TICKS)),
    // Version 1, in which a frame can also be shown earlier than its place in the file.
    ...(late.some(Boolean) ? [table('ctts', 0x1000000, u32(late.length, ...late.flatMap((ticks) => [1, ticks])))] : []),
    table('stss', 0, u32(keys.length, ...keys)),
    table('stsc', 0, u32(1, 1, frames.length, 1)),
    table('stsz', 0, u32(0, frames.length, ...frames.map((frame) => frame.data.length))),
    table('stco', 0, u32(1, start)),
  );
}

function movie(track: VideoTrack, start: number): Uint8Array {
  const { width, height, frameRate, frames } = track;
  const scale = frameRate * TICKS;
  const length = frames.length * TICKS;
  const here = table('dref', 0, u32(1), table('url ', 1));
  return box(
    'moov',
    table('mvhd', 0, u32(0, 0, scale, length, 0x10000), u16(0x100, 0), u32(0, 0), UPRIGHT, new Uint8Array(24), u32(2)),
    box(
      'trak',
      // Flags: on, and part of the video.
      table('tkhd', 3, u32(0, 0, 1, 0, length, 0, 0), u16(0, 0, 0, 0), UPRIGHT, u32(width * 0x10000, height * 0x10000)),
      box(
        'mdia',
        table('mdhd', 0, u32(0, 0, scale, length), u16(NO_LANGUAGE, 0)),
        table('hdlr', 0, u32(0), letters('vide'), u32(0, 0, 0), letters('Video\0')),
        box('minf', table('vmhd', 1, u16(0, 0, 0, 0)), box('dinf', here), sampleTables(track, start)),
      ),
    ),
  );
}

export function mp4File(track: VideoTrack): Uint8Array {
  const type = box('ftyp', letters('isom'), u32(0x200), letters('isomiso2avc1mp41'));
  // The size of this part does not depend on the number in it.
  const start = type.length + movie(track, 0).length + 8;
  return join([type, movie(track, start), box('mdat', ...track.frames.map((frame) => frame.data))]);
}
