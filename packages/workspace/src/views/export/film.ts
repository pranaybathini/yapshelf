import type { Film } from '@yapshelf/core/drawing';
import { mp4File, type VideoFrameData } from '@yapshelf/core/mp4';
import { paintSheet } from './paint';

const FRAME_RATE = 30;
/** A film of 1280 by 720 becomes a video in full HD. */
const SCALE = 1.5;
/** H.264 up to full HD, from the best kind to the one that every device can play. */
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.420028'];
const BITS_PER_SECOND = 8_000_000;
/** Seconds between the frames from which a player can start. */
const KEY_EVERY = 2;
/** Frames that wait for the encoder. More would only take memory. */
const MOST_WAITING = 6;
const MICROSECONDS = 1_000_000;

/** H.264 needs even numbers. */
const pixels = (length: number) => Math.round((length * SCALE) / 2) * 2;

/** "1,920 × 1,080 pixels" */
export const filmSize = ({ width, height }: Film) => `${pixels(width).toLocaleString()} × ${pixels(height).toLocaleString()} pixels`;

async function configFor(film: Film): Promise<VideoEncoderConfig | undefined> {
  if (typeof VideoEncoder === 'undefined') return;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = { codec, width: pixels(film.width), height: pixels(film.height), framerate: FRAME_RATE, bitrate: BITS_PER_SECOND, avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => undefined))?.supported) return config;
  }
}

/** Whether this browser can make a video of it. */
export const canFilm = async (film: Film) => (await configFor(film)) !== undefined;

/** Lets the page answer clicks in between. Unlike a timer, this does not slow down when the tab is in the background. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(undefined);
  });

/**
 * Makes an MP4 file on this device. Every frame is drawn for its own moment, so a slow computer takes longer but gets the
 * same video. `progress` hears how much is done, from 0 to 1.
 */
export async function filmToMp4(film: Film, { signal, progress }: { signal: AbortSignal; progress: (done: number) => void }): Promise<Uint8Array> {
  const config = await configFor(film);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!config || !ctx) throw new Error('This browser cannot make videos.');
  signal.throwIfAborted();
  canvas.width = config.width;
  canvas.height = config.height;

  const total = Math.round(film.seconds * FRAME_RATE);
  const frames: VideoFrameData[] = [];
  let decoder: VideoDecoderConfig | undefined;
  let stop!: (reason: unknown) => void;
  const stopped = new Promise<never>((_, reject) => (stop = reject));
  // It is only looked at while waiting for something.
  stopped.catch(() => undefined);
  const encoder = new VideoEncoder({
    output(chunk, about) {
      decoder ??= about?.decoderConfig;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ data, key: chunk.type === 'key', at: Math.round((chunk.timestamp * FRAME_RATE) / MICROSECONDS) });
      progress(frames.length / total);
    },
    error: (error) => stop(error),
  });
  const cancel = () => stop(signal.reason);
  signal.addEventListener('abort', cancel);
  try {
    encoder.configure(config);
    for (let i = 0; i < total; i++) {
      while (encoder.encodeQueueSize >= MOST_WAITING) await Promise.race([stopped, new Promise((next) => encoder.addEventListener('dequeue', next, { once: true }))]);
      await Promise.race([stopped, breathe()]);
      paintSheet(ctx, film, film.at(i / FRAME_RATE), SCALE);
      const frame = new VideoFrame(canvas, { timestamp: (i * MICROSECONDS) / FRAME_RATE, duration: MICROSECONDS / FRAME_RATE });
      encoder.encode(frame, { keyFrame: i % (KEY_EVERY * FRAME_RATE) === 0 });
      frame.close();
    }
    await Promise.race([stopped, encoder.flush()]);
  } finally {
    signal.removeEventListener('abort', cancel);
    if (encoder.state !== 'closed') encoder.close();
  }
  if (!decoder?.description || frames.length !== total) throw new Error('The video is not complete.');
  return mp4File({ width: config.width, height: config.height, frameRate: FRAME_RATE, setup: bytesOf(decoder.description), colour: decoder.colorSpace, frames });
}

const bytesOf = (source: AllowSharedBufferSource) => (ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : new Uint8Array(source));
