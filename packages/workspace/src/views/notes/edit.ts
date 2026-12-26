/** Small edits to Markdown in a text box, the way a notes app does them. Each gives the part to replace and what to select after. */

export interface Edit {
  from: number;
  to: number;
  text: string;
  select: [number, number];
}

/** Puts marks around the selection, or takes them away when they are there. */
export function wrapped(value: string, start: number, end: number, mark: string): Edit {
  const n = mark.length;
  const inner = value.slice(start, end);
  if (value.slice(start - n, start) === mark && value.slice(end, end + n) === mark) {
    return { from: start - n, to: end + n, text: inner, select: [start - n, end - n] };
  }
  return { from: start, to: end, text: `${mark}${inner}${mark}`, select: [start + n, end + n] };
}

const LIST_MARK = /^(\s*)(?:[-*+] \[[ xX]\] |[-*+] |\d+[.)] |#{1,6} |> )?/;

/** Starts every selected line with a mark, in place of the one it has, or takes the mark away again. */
export function lineMarked(value: string, start: number, end: number, mark: string): Edit {
  const from = value.lastIndexOf('\n', start - 1) + 1;
  const next = value.indexOf('\n', end);
  const to = next === -1 ? value.length : next;
  const lines = value.slice(from, to).split('\n');
  const indent = (line: string) => LIST_MARK.exec(line)![1]!;
  const has = lines.every((line) => line.startsWith(indent(line) + mark));
  const text = lines.map((line) => (has ? indent(line) + line.slice(indent(line).length + mark.length) : indent(line) + mark + line.replace(LIST_MARK, ''))).join('\n');
  const caret = from + text.length;
  return { from, to, text, select: start === end ? [caret, caret] : [from, caret] };
}

/** Enter in a list starts the next point. Enter in an empty point ends the list. */
export function nextLine(value: string, at: number): Edit | undefined {
  const from = value.lastIndexOf('\n', at - 1) + 1;
  const line = value.slice(from, at);
  const m = /^(\s*)(?:([-*+] )(\[[ xX]\] )?|(\d{1,6})([.)] ))/.exec(line);
  if (!m) return undefined;
  if (line.length === m[0].length) return { from, to: at, text: '', select: [from, from] };
  const text = `\n${m[1]}${m[2] ? m[2] + (m[3] ? '[ ] ' : '') : `${Number(m[4]) + 1}${m[5]}`}`;
  return { from: at, to: at, text, select: [at + text.length, at + text.length] };
}

const TASK = /^((?:\s|>)*(?:[-*+]|\d{1,9}[.)])\s+\[)([ xX])\]\s+\S/;
const FENCE = /^(?:\s|>)*(```|~~~)/;

/** The text with one to-do ticked, or not any more. They are counted from the top, as they are on the page. */
export function taskTicked(value: string, index: number, done: boolean): string {
  const lines = value.split('\n');
  let fence: string | undefined;
  let count = 0;
  for (const [i, line] of lines.entries()) {
    const mark = FENCE.exec(line)?.[1];
    if (mark && (!fence || fence === mark)) fence = fence ? undefined : mark;
    const task = fence || mark ? null : TASK.exec(line);
    if (!task || count++ !== index) continue;
    const at = task[1]!.length;
    if ((task[2] !== ' ') !== done) lines[i] = `${line.slice(0, at)}${done ? 'x' : ' '}${line.slice(at + 1)}`;
    break;
  }
  return lines.join('\n');
}

/** What is typed after `[[` right before the caret, while it can still be the name of something. */
export function linkBeingTyped(value: string, at: number): { from: number; query: string } | undefined {
  const m = /\[\[([^[\]\n]{0,60})$/.exec(value.slice(Math.max(0, at - 62), at));
  return m ? { from: at - m[0].length, query: m[1]! } : undefined;
}

/** Makes an edit as if it was typed, so that undo in the browser takes it back. */
export function apply(box: HTMLTextAreaElement, edit: Edit): void {
  box.focus();
  box.setSelectionRange(edit.from, edit.to);
  const typed = typeof document.execCommand === 'function' && document.execCommand(edit.text ? 'insertText' : 'delete', false, edit.text);
  if (!typed) box.setRangeText(edit.text, edit.from, edit.to, 'end');
  box.setSelectionRange(...edit.select);
}
