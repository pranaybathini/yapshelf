import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/**
 * Makes the Excalidraw package fit an app that never talks to a server. As published it takes fonts
 * from a CDN when they are missing, knows the addresses of its own services and can show posts of
 * other sites with their scripts. This changes its files while they are bundled, and puts its fonts
 * in the build under `excalidraw/fonts`.
 *
 * Every change must find what it looks for. When a new version of the package has other code, the
 * build stops here, so nothing can come back unseen.
 */
const PACKAGE = /[\\/]@excalidraw[\\/]excalidraw[\\/]dist[\\/]prod[\\/][\w.-]+\.js$/;

/** Not copied: 12 MB for Chinese, Japanese and Korean, which the system font writes instead, and a font that the board does not offer. */
const LEFT_OUT = ['Xiaolai', 'Liberation'];

/** What marks a file, and the changes that it needs. */
const CHANGES = [
  {
    has: 'VITE_APP_BACKEND_V2_GET_URL:',
    edits: [
      [/VITE_APP_(\w+):"https?:\/\/[^"]*"/g, 'VITE_APP_$1:""'],
      [/VITE_APP_FIREBASE_CONFIG:'[^']*'/, "VITE_APP_FIREBASE_CONFIG:'{}'"],
      [/VITE_APP_PLUS_EXPORT_PUBLIC_KEY:`[^`]*`/, 'VITE_APP_PLUS_EXPORT_PUBLIC_KEY:""'],
    ],
  },
  {
    has: 'ASSETS_FALLBACK_URL',
    edits: [
      [/return ([\w$]+)\.push\(new URL\([\w$]+,[\w$]+\.ASSETS_FALLBACK_URL\)\),\1\}/, 'return $1}'],
      [/`https:\/\/esm\.sh\/.*?\/dist\/prod\/`/, '""'],
      // The scripts of posts from other sites.
      [/<script\b[^>]*\ssrc="[^"]*"[^>]*><\\\/script>/g, ''],
      // The fonts that are left out have no files, so they are never asked for.
      [new RegExp(`(?:var [\\w$]+="\\./fonts/${LEFT_OUT[0]}/[^"]+";)+`), ''],
      [new RegExp(`var ([\\w$]+)="\\./fonts/${LEFT_OUT[1]}/[^"]+";var ([\\w$]+)=\\[\\{uri:\\1\\}\\];`), 'var $2=[];'],
      [/var ([\w$]+)=\[(?:\{uri:[\w$]+,descriptors:\{unicodeRange:"[^"]*"\}\},?){150,}\];/, 'var $1=[];'],
      // Fonts in an exported picture are whole, so there is no work for a worker.
      [/=typeof Worker<"u"(?=,)/, '=!1'],
    ],
  },
  {
    // The app is in English.
    has: '"./locales/ar-SA.json":',
    edits: [[/"\.\/locales\/(?!en\.|percentages\.)[\w-]+\.json":\(\)=>import\("[^"]+"\),?/g, '']],
  },
];

/** In place of 1.8 MB that cuts fonts down with WebAssembly, which the extension does not allow. */
const WHOLE_FONTS = `
const toBase64 = (buffer) => {
  let text = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return 'data:font/woff2;base64,' + btoa(text);
};
const whole = async (buffer) => buffer;
export { whole as c, toBase64 as d };
export const a = { Subset: 'SUBSET' };
export const b = async (buffer) => toBase64(buffer);
`;

/** The folder of the published files. Node may give the ones for development, which are next to it. */
const published = () => join(dirname(createRequire(import.meta.url).resolve('@excalidraw/excalidraw')), '../prod');

/** @returns {import('vite').Plugin} */
export function offlineExcalidraw() {
  return {
    name: 'offline-excalidraw',
    apply: 'build',
    enforce: 'pre',
    /** The published files, also in a build for development: only those are changed below. */
    resolveId(name) {
      return name === '@excalidraw/excalidraw' ? { id: join(published(), 'index.js'), moduleSideEffects: false } : null;
    },
    transform(code, id) {
      if (!PACKAGE.test(id.split('?')[0])) return null;
      if (code.includes('AGFzbQ') || /WebAssembly\.instantiate/.test(code)) return { code: WHOLE_FONTS, map: null };
      const change = CHANGES.find(({ has }) => code.includes(has));
      if (!change) return null;
      for (const [from, to] of change.edits) {
        const next = code.replace(from, to);
        if (next === code) throw new Error(`offline-excalidraw: ${from} is not in ${id}. Read what changed in the package before you change this.`);
        code = next;
      }
      return { code, map: null };
    },
    generateBundle(_, bundle) {
      const used = Object.values(bundle).some((file) => file.type === 'chunk' && file.moduleIds.some((id) => PACKAGE.test(id)));
      if (!used) return;
      const fonts = join(published(), 'fonts');
      for (const family of readdirSync(fonts)) {
        if (LEFT_OUT.includes(family)) continue;
        for (const file of readdirSync(join(fonts, family))) {
          this.emitFile({ type: 'asset', fileName: `excalidraw/fonts/${family}/${file}`, source: readFileSync(join(fonts, family, file)) });
        }
      }
    },
  };
}
