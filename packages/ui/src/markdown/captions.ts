/** Older captures kept paragraph breaks in alt text, splitting one image into multiple Markdown blocks. */
export function joinImageCaptions(source: string): string {
  if (!source.includes('![') || !source.includes('\n')) return source;
  const normalize = (text: string) =>
    text.replace(/!\[([^[\]]{1,8192})\](?=\(https:\/\/[^\s)]+\))/g, (match: string, alt: string) =>
      alt.includes('\n') ? '![' + alt.replace(/\s+/g, ' ').trim() + ']' : match,
    );

  // Preserve literal examples in backtick and tilde fences, including unfinished blocks.
  let fence = '';
  let start = 0;
  let output = '';
  for (const line of source.matchAll(/^ {0,3}(`{3,}|~{3,})([^\n]*)/gm)) {
    const marker = line[1]!;
    if (!fence) {
      if (marker.startsWith('`') && line[2]!.includes('`')) continue;
      output += normalize(source.slice(start, line.index));
      start = line.index;
      fence = marker;
    } else if (marker.startsWith(fence) && !line[2]!.trim()) {
      const end = line.index + line[0].length;
      output += source.slice(start, end);
      start = end;
      fence = '';
    }
  }
  return output + (fence ? source.slice(start) : normalize(source.slice(start)));
}
