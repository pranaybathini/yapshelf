export type Block = { kind: 'text'; text: string } | { kind: 'code'; lang: string; code: string };

/**
 * Splits Markdown into prose and fenced code blocks for display. Everything is shown
 * as text (React escapes it); no HTML from a conversation is ever rendered.
 */
export function splitBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.split('\n');
  let text: string[] = [];
  let i = 0;
  const flushText = () => {
    const t = text.join('\n').replace(/^\n+|\n+$/g, '');
    if (t) blocks.push({ kind: 'text', text: t });
    text = [];
  };
  while (i < lines.length) {
    const line = lines[i]!;
    const open = /^(\s{0,3})(`{3,}|~{3,})\s*([\w+#.-]*)/.exec(line);
    if (open) {
      const fenceChars = open[2]!;
      const close = new RegExp(`^\\s{0,3}${fenceChars[0] === '`' ? '`' : '~'}{${fenceChars.length},}\\s*$`);
      const code: string[] = [];
      let j = i + 1;
      while (j < lines.length && !close.test(lines[j]!)) code.push(lines[j++]!);
      flushText();
      blocks.push({ kind: 'code', lang: open[3] ?? '', code: code.join('\n') });
      i = j + 1;
      continue;
    }
    text.push(line);
    i++;
  }
  flushText();
  return blocks;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function formatDate(ms: number | undefined): string {
  return ms === undefined ? '' : dateFormat.format(ms);
}

export function formatDateTime(ms: number | undefined): string {
  return ms === undefined ? '' : dateTimeFormat.format(ms);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

export function downloadBytes(bytes: Uint8Array | string, fileName: string, type: string): void {
  const blob = new Blob([bytes as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
