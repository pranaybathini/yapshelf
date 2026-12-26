/** Half a character, as when a title was cut in the middle of an emoji. No program can read a file with one in it. */
export const wholeCharacters = (text: string): string => text.replace(/\p{Surrogate}/gu, '\ufffd');

/** Text for in an XML file, also between quotes. Drops the characters that XML does not allow. */
export const xmlText = (text: string): string =>
  wholeCharacters(text)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
