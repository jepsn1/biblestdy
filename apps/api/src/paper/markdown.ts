/**
 * The markdown a paper note is made of, as a small tree: what a reader wrote
 * goes in, and exactly what the note editor (MDXEditor) would write itself
 * comes out, so opening the note changes nothing. The editor's own rules, not
 * CommonMark's freedom: `*` bullets, `***` rules, padded tables, `<u>`
 * outermost, `=` and `~` escaped.
 *
 * Text is kept as plain characters with a format each, so words can be found,
 * replaced and linked by position, whatever they are wrapped in.
 */

export const BOLD = 1;
export const ITALIC = 2;
export const UNDERLINE = 4;

export interface InlineLink {
  start: number;
  end: number;
  /** The whole link, ready to write. */
  markdown: string;
}

/** A run of text: what is read, its formats, its links. '\n' = a line break. */
export interface Inline {
  text: string;
  /** Per character: BOLD | ITALIC | UNDERLINE. */
  format: number[];
  links: InlineLink[];
}

export type Block =
  | { type: 'heading'; depth: number; inline: Inline }
  | { type: 'paragraph'; inline: Inline }
  | { type: 'list'; ordered: boolean; items: Block[][] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'table'; rows: Inline[][] }
  | { type: 'rule' };

// ---- reading ------------------------------------------------------------

const HEADING = /^\s*(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^\s*>\s?/;
const FENCE = /^\s*(?:`{3,}|~{3,})/;
const BULLET = /^(\s*)([-*+•])\s+(\S.*)$/;
const NUMBER = /^(\s*)(\d{1,9})[.)]\s+(\S.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

interface Marker {
  indent: number;
  /** null = a bullet. */
  number: number | null;
  /** Where the item's text starts in the line. */
  textAt: number;
  text: string;
}

function markerOf(line: string): Marker | null {
  if (RULE.test(line)) return null;
  const m = BULLET.exec(line) ?? NUMBER.exec(line);
  if (!m) return null;
  return {
    indent: m[1].length,
    number: /\d/.test(m[2]) ? Number(m[2]) : null,
    textAt: line.length - m[3].length,
    text: m[3],
  };
}

export function parseMarkdown(markdown: string): Block[] {
  return parseBlocks(
    markdown.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'),
  );
}

function parseBlocks(lines: string[]): Block[] {
  const out: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    for (const text of joinLines(paragraph)) {
      const inline = parseInline(text);
      if (inline.text) out.push({ type: 'paragraph', inline });
    }
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '' || FENCE.test(line)) {
      flush();
      continue;
    }
    if (RULE.test(line)) {
      flush();
      out.push({ type: 'rule' });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const inline = parseInline(heading[2] ?? '');
      if (inline.text) {
        out.push({ type: 'heading', depth: heading[1].length, inline });
      }
      continue;
    }
    if (QUOTE.test(line)) {
      flush();
      const inner: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++) {
        inner.push(lines[i].replace(QUOTE, ''));
      }
      i--;
      const blocks = parseBlocks(inner);
      if (blocks.length > 0) out.push({ type: 'quote', blocks });
      continue;
    }
    if (line.includes('|') && TABLE_RULE.test(lines[i + 1] ?? '')) {
      const width = cells(line).length;
      if (width === cells(lines[i + 1]).length) {
        flush();
        const rows = [cells(line)];
        for (i += 2; i < lines.length && lines[i].includes('|'); i++) {
          rows.push(cells(lines[i]));
        }
        i--;
        out.push({
          type: 'table',
          rows: rows.map((row) =>
            Array.from({ length: width }, (_, c) => oneLine(row[c] ?? '')),
          ),
        });
        continue;
      }
    }
    const marker = markerOf(line);
    // Only "1." can begin a list: the editor numbers every list from 1, so
    // "3." or "1986." stays as written, in a paragraph of its own
    if (marker && (marker.number === null || marker.number === 1)) {
      flush();
      const { items, next } = parseItems(lines, i, marker);
      i = next - 1;
      if (items.length === 0) continue;
      const ordered = marker.number !== null;
      const last = out.at(-1);
      if (last?.type === 'list' && last.ordered === ordered) {
        last.items.push(...items);
      } else out.push({ type: 'list', ordered, items });
      continue;
    }
    if (marker) flush();
    paragraph.push(line);
  }
  flush();
  return out;
}

/** The items of the list that starts at `from`, and the line after it. */
function parseItems(
  lines: string[],
  from: number,
  first: Marker,
): { items: Block[][]; next: number } {
  const items: Block[][] = [];
  let own: string[] = [];
  let number = first.number;
  const close = () => items.push(...itemsOf(own));
  let i = from;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (i === from) {
      own = [first.text];
      continue;
    }
    const indent = line.length - line.trimStart().length;
    if (line.trim() === '') {
      const after = lines.slice(i).find((l) => l.trim() !== '');
      if (after === undefined) break;
      const next = markerOf(after);
      const inside =
        after.length - after.trimStart().length >= first.indent + 2;
      if (!inside && !(next && sibling(next, first, number))) break;
      own.push('');
      continue;
    }
    if (indent >= first.indent + 2) {
      own.push(line.slice(Math.min(indent, first.textAt)));
      continue;
    }
    const marker = markerOf(line);
    if (marker && sibling(marker, first, number)) {
      close();
      own = [marker.text];
      number = marker.number;
      continue;
    }
    // Another block begins; anything else is the item's own line, wrapped
    if (
      marker ||
      own.at(-1) === '' ||
      QUOTE.test(line) ||
      HEADING.test(line) ||
      RULE.test(line)
    ) {
      break;
    }
    own.push(line.trim());
  }
  close();
  return { items, next: i };
}

/** The same list goes on: the same kind, and the next number. */
const sibling = (m: Marker, first: Marker, number: number | null) =>
  m.indent < first.indent + 2 &&
  (number === null ? m.number === null : m.number === number + 1);

/** An item's lines as the editor can hold them: text first, then lists,
 * quotes and tables. More text joins the first, on a line of its own; an item
 * that holds only a list ("- - x") is that list's items. */
function itemsOf(lines: string[]): Block[][] {
  const text: Inline[] = [];
  const rest: Block[] = [];
  for (const block of parseBlocks(lines)) {
    if (block.type === 'paragraph' || block.type === 'heading') {
      text.push(block.inline);
    } else if (block.type === 'list') {
      const last = rest.at(-1);
      if (last?.type === 'list') last.items.push(...block.items);
      else rest.push(block);
    } else if (block.type !== 'rule') rest.push(block);
  }
  if (text.length > 0) {
    return [[{ type: 'paragraph', inline: text.reduce(joinInline) }, ...rest]];
  }
  return rest.flatMap((block) =>
    block.type === 'list'
      ? block.items
      : [
          [
            {
              type: 'paragraph' as const,
              inline: inlinesOf([block]).reduce(joinInline),
            },
          ],
        ],
  );
}

/** Every text in the blocks, in reading order. */
export function inlinesOf(blocks: Block[]): Inline[] {
  return blocks.flatMap((block): Inline[] => {
    switch (block.type) {
      case 'heading':
      case 'paragraph':
        return [block.inline];
      case 'list':
        return block.items.flatMap(inlinesOf);
      case 'quote':
        return inlinesOf(block.blocks);
      case 'table':
        return block.rows.flat();
      case 'rule':
        return [];
    }
  });
}

/** A paragraph's lines as one text each: a wrapped line joins the one before;
 * a trailing backslash (or two spaces) is a deliberate break. The editor
 * doesn't keep hard breaks, so what follows one is a paragraph of its own. */
function joinLines(lines: string[]): string[] {
  const out: string[] = [];
  let open = false;
  for (const line of lines) {
    const broken = /(?:^|[^\\])(?:\\\\)*\\$/.test(line.trimEnd());
    const hard = broken || / {2,}$/.test(line);
    const text = (broken ? line.trimEnd().slice(0, -1) : line).trim();
    if (open) out[out.length - 1] += ` ${text}`;
    else out.push(text);
    open = !hard;
  }
  return out
    .flatMap((t) => t.split(/<br\s*\/?>/i))
    .map((t) => t.trim())
    .filter((t) => t !== '');
}

const oneLine = (text: string) =>
  parseInline(text.replace(/\s*<br\s*\/?>\s*/gi, ' ').trim());

/** A table row's cells. Bars that are escaped or inside ⟦a|b⟧ are text. */
function cells(line: string): string[] {
  const out = [''];
  let doubt = false;
  const row = line.trim().replace(/^\|/, '');
  for (let i = 0; i < row.length; i++) {
    const c = row[i];
    if (c === '⟦') doubt = true;
    if (c === '⟧') doubt = false;
    if (c === '\\' && row[i + 1] === '|') {
      out[out.length - 1] += '|';
      i++;
    } else if (c === '|' && !doubt) out.push('');
    else out[out.length - 1] += c;
  }
  if (out.length > 1 && out.at(-1)?.trim() === '') out.pop();
  return out.map((c) => c.trim());
}

// ---- inline -------------------------------------------------------------

function joinInline(a: Inline, b: Inline): Inline {
  return {
    text: `${a.text}\n${b.text}`,
    format: [...a.format, 0, ...b.format],
    links: [
      ...a.links,
      ...b.links.map((l) => ({
        ...l,
        start: l.start + a.text.length + 1,
        end: l.end + a.text.length + 1,
      })),
    ],
  };
}

const IMAGE = /!\[(?:\\.|[^\]\\])*\]\([^()\s]*(?:\s+"[^"]*")?\)/y;
const LINK = /\[((?:\\.|[^\]\\])*)\]\([^()\s]+(?:\s+"[^"]*")?\)/y;
const AUTOLINK = /<((?:https?:\/\/|mailto:)[^\s<>]+)>/y;
const COMMENT = /<!--[\s\S]*?-->/y;
const TAG =
  /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)(?:\s+[\w:-]+=(?:"[^"]*"|'[^']*'|[^\s"'>]+))*\s*\/?>/y;
const CODE = /(`+)([^`]+)\1(?!`)/y;
const ENTITY = /&(amp|lt|gt|quot|nbsp|#39);/y;
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  nbsp: ' ',
  '#39': "'",
};
const PUNCTUATION = /[!-/:-@[-`{-~]/;
const WORD = /[\p{L}\p{N}]/u;

/** Reads one text's markdown. Links become their words; images, code marks
 * and any HTML but `<u>` go. A mark without a partner is just a character. */
export function parseInline(source: string): Inline {
  const chars: string[] = [];
  const format: number[] = [];
  walk(source, 0);
  return trimmed(chars.join(''), format);

  function walk(s: string, start: number) {
    let now = start;
    const put = (text: string) => {
      chars.push(text);
      for (let k = 0; k < text.length; k++) format.push(now);
    };
    const at = (re: RegExp, i: number) => {
      re.lastIndex = i;
      return re.exec(s);
    };
    for (let i = 0; i < s.length;) {
      const c = s[i];
      let m: RegExpExecArray | null;
      if (c === '\\' && PUNCTUATION.test(s[i + 1] ?? '')) {
        put(s[i + 1]);
        i += 2;
      } else if (c === '!' && (m = at(IMAGE, i))) i += m[0].length;
      else if (c === '[' && (m = at(LINK, i))) {
        walk(m[1], now);
        i += m[0].length;
      } else if (c === '<' && (m = at(AUTOLINK, i))) {
        put(m[1]);
        i += m[0].length;
      } else if (c === '<' && (m = at(COMMENT, i))) i += m[0].length;
      else if (c === '<' && (m = at(TAG, i))) {
        i += m[0].length;
        if (m[2].toLowerCase() !== 'u') continue;
        if (m[1]) now &= ~UNDERLINE;
        else if (/<\/u\s*>/i.test(s.slice(i))) now |= UNDERLINE;
      } else if (c === '`' && (m = at(CODE, i))) {
        put(m[2]);
        i += m[0].length;
      } else if (c === '&' && (m = at(ENTITY, i))) {
        put(ENTITIES[m[1]]);
        i += m[0].length;
      } else if (c === '*' || c === '_') {
        let run = 1;
        while (s[i + run] === c) run++;
        i += mark(s, i, run, put, (bit) => {
          now ^= bit;
          return (now & bit) !== 0;
        });
      } else {
        put(c);
        i++;
      }
    }

    /** One `*` or `_` run: turns formats on or off, or is text. Returns how
     * many characters it took. */
    function mark(
      s: string,
      i: number,
      run: number,
      put: (t: string) => void,
      flip: (bit: number) => boolean,
    ): number {
      const c = s[i];
      const before = s[i - 1] ?? ' ';
      const after = s[i + run] ?? ' ';
      const inWord = c === '_' && WORD.test(before) && WORD.test(after);
      const wants = run >= 3 ? [BOLD, ITALIC] : run === 2 ? [BOLD] : [ITALIC];
      if (run > 3 || inWord) {
        put(c.repeat(run));
        return run;
      }
      const closing = wants.filter((bit) => now & bit);
      if (closing.length > 0 && !/\s/.test(before)) {
        closing.forEach(flip);
        return closing.reduce((n, bit) => n + (bit === BOLD ? 2 : 1), 0);
      }
      const opens =
        !/\s/.test(after) && wants.every((bit) => closes(s, i + run, c, bit));
      if (opens && closing.length === 0) wants.forEach(flip);
      else put(c.repeat(run));
      return run;
    }
  }
}

/** Whether a format opened before `from` is closed later on. */
function closes(s: string, from: number, c: string, bit: number): boolean {
  const runs = c === '*' ? /(\\.)|(\*+)/g : /(\\.)|(_+)/g;
  runs.lastIndex = from;
  for (let m = runs.exec(s); m; m = runs.exec(s)) {
    if (!m[2] || /\s/.test(s[m.index - 1])) continue;
    const n = m[2].length;
    if (n === 3 || n === (bit === BOLD ? 2 : 1)) return true;
  }
  return false;
}

/** Without outer whitespace, and with each inner stretch of it as one space. */
function trimmed(text: string, format: number[]): Inline {
  let out = '';
  const kept: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const space = /\s/.test(text[i]);
    if (space && (out === '' || out.endsWith(' '))) continue;
    out += space ? ' ' : text[i];
    kept.push(format[i]);
  }
  const end = out.trimEnd().length;
  return { text: out.slice(0, end), format: kept.slice(0, end), links: [] };
}

// ---- writing ------------------------------------------------------------

export function writeMarkdown(blocks: Block[]): string {
  return blocks.map(writeBlock).join('\n\n');
}

function writeBlock(block: Block): string {
  switch (block.type) {
    case 'heading':
      return `${'#'.repeat(block.depth)} ${writeInline(block.inline, 'heading')}`;
    case 'paragraph':
      return writeInline(block.inline, 'paragraph');
    case 'rule':
      return '***';
    case 'quote':
      return writeMarkdown(block.blocks)
        .split('\n')
        .map((l) => (l === '' ? '>' : `> ${l}`))
        .join('\n');
    case 'list':
      return block.items
        .map((item, i) => {
          const marker = block.ordered ? `${i + 1}. ` : '* ';
          return item
            .map(writeBlock)
            .join('\n')
            .split('\n')
            .map((l, n) => (n === 0 ? marker : ' '.repeat(marker.length)) + l)
            .join('\n')
            .trimEnd();
        })
        .join('\n');
    case 'table':
      return writeTable(block.rows);
  }
}

function writeTable(rows: Inline[][]): string {
  const text = rows.map((r) => r.map((c) => writeInline(c, 'cell')));
  const widths = text[0].map((_, c) =>
    Math.max(1, ...text.map((r) => r[c].length)),
  );
  const line = (row: string[]) =>
    `| ${row.map((c, i) => c.padEnd(widths[i])).join(' | ')} |`;
  const [head, ...body] = text;
  return [
    line(head),
    line(widths.map((w) => '-'.repeat(w))),
    ...body.map(line),
  ].join('\n');
}

type Place = 'heading' | 'paragraph' | 'cell';

interface Tree {
  bit: number;
  start: number;
  end: number;
  children: (Tree | string)[];
}

const OPEN: Record<number, string> = {
  [UNDERLINE]: '<u>',
  [ITALIC]: '*',
  [BOLD]: '**',
};
const CLOSE: Record<number, string> = { ...OPEN, [UNDERLINE]: '</u>' };
/** The order the editor nests new formats in, outermost first. */
const NESTING = [UNDERLINE, ITALIC, BOLD];

function writeInline(inline: Inline, place: Place): string {
  const { text } = inline;
  const format = [...inline.format];
  // The editor can't wrap a link in a format, or carry one over a line break
  for (const l of inline.links) format.fill(0, l.start, l.end);
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') format[i] = 0;
  let root = treeOf(inline, format, place);
  while (loosen(root, text, format)) root = treeOf(inline, format, place);
  const out = root.children.map(writeTree).join('');
  if (place === 'cell') return out.replace(/\|/g, '\\|');
  // The editor writes a space for a line break before `<u>`
  return place === 'paragraph'
    ? atLineStarts(out.replace(/\n(?=<u>)/g, ' '))
    : out;
}

/** The text as nested formats, the way the editor nests them: those that go on
 * from the run before stay outside the new ones. */
function treeOf({ text, links }: Inline, format: number[], place: Place): Tree {
  const root: Tree = { bit: 0, start: 0, end: text.length, children: [] };
  let before = 0;
  for (let i = 0; i < text.length;) {
    const link = links.find((l) => l.start === i);
    if (link) {
      root.children.push(link.markdown);
      before = 0;
      i = link.end;
      continue;
    }
    const f = format[i];
    const linkAt = (k: number) => links.some((l) => l.start === k);
    let end = i + 1;
    while (end < text.length && format[end] === f && !linkAt(end)) end++;
    let node = root;
    for (const shared of [true, false]) {
      for (const bit of NESTING) {
        if (!(f & bit) || Boolean(before & bit) !== shared) continue;
        const last = node.children.at(-1);
        if (typeof last === 'object' && last.bit === bit) {
          last.end = end;
          node = last;
        } else {
          const next: Tree = { bit, start: i, end, children: [] };
          node.children.push(next);
          node = next;
        }
      }
    }
    node.children.push(escaped(text, i, end, place, linkAt(end)));
    before = f;
    i = end;
  }
  return root;
}

const writeTree = (node: Tree | string): string =>
  typeof node === 'string'
    ? node
    : OPEN[node.bit] + node.children.map(writeTree).join('') + CLOSE[node.bit];

/** Takes a format off the characters at its edges where markdown would not
 * read the mark back: spaces, punctuation against a word (`**(a)**b`), and
 * one that begins right where another ends. True = something changed. */
function loosen(root: Tree, text: string, format: number[]): boolean {
  let changed = false;
  const clear = (bit: number, from: number, to: number) => {
    for (let i = from; i < to; i++) format[i] &= ~bit;
    changed = true;
  };
  const word = (i: number) => WORD.test(text[i] ?? '');
  const visit = (parent: Tree) => {
    parent.children.forEach((node, n) => {
      if (typeof node === 'string') return;
      visit(node);
      const { bit, start, end, children } = node;
      if (/\s/.test(text[start])) return clear(bit, start, start + 1);
      if (/\s/.test(text[end - 1])) return clear(bit, end - 1, end);
      if (bit === UNDERLINE) return;
      const prev = parent.children[n - 1];
      const afterMark = typeof prev === 'object' && prev.bit !== UNDERLINE;
      // A mark next to a word on one side needs a word on the other
      const opens = !word(start - 1) || typeof children[0] === 'string';
      const closes = !word(end) || typeof children.at(-1) === 'string';
      if (afterMark || !opens || !closes) clear(bit, start, end);
      else if (word(start - 1) && !word(start)) clear(bit, start, start + 1);
      else if (word(end) && !word(end - 1)) clear(bit, end - 1, end);
    });
  };
  visit(root);
  return changed;
}

function escaped(
  text: string,
  from: number,
  to: number,
  place: Place,
  beforeLink: boolean,
): string {
  let out = '';
  for (let i = from; i < to; i++) {
    const c = text[i];
    const next = text[i + 1];
    const special =
      '*_`[<~='.includes(c) ||
      (c === '&' && i < to - 1 && /[#A-Za-z]/.test(next)) ||
      (c === '(' && i > from && text[i - 1] === ']') ||
      (c === '\\' &&
        (next === undefined
          ? place !== 'cell'
          : i === to - 1 || PUNCTUATION.test(next))) ||
      (c === '!' && beforeLink && i === to - 1) ||
      (c === '#' && place === 'heading' && next === undefined);
    out += special ? `\\${c}` : c;
  }
  return out;
}

/** What would begin another block at the start of a line. */
function atLineStarts(text: string): string {
  return text
    .split('\n')
    .map((l) =>
      l
        .replace(/^(\d+)(\)|\.(?=\s|$))/, '$1\\$2')
        .replace(
          /^(?:[#>]|\|(?=[\s:-])|:(?=-)|\+(?=\s|$)|-(?=[\s:|-]|$))/,
          '\\$&',
        ),
    )
    .join('\n');
}
