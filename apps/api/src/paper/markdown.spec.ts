import { describe, expect, it } from 'vitest';
import { parseMarkdown, writeMarkdown } from './markdown';

const rewrite = (md: string) => writeMarkdown(parseMarkdown(md));

/** What MDXEditor 4.0.4 writes back unchanged, as found by running it. */
describe('markdown as the editor writes it', () => {
  it.each([
    'A line with *one*, **two** and <u>three</u>.',
    '# One\n\n## Two\n\ntext',
    '* a\n* b\n  * c\n    * d\n* e',
    '1. a\n2. b\n   * c\n3. d',
    '* a\n  > in the margin\n* b',
    '> a\n>\n> * b\n> * c',
    '| a    | b |\n| ---- | - |\n| long | c |',
    'a\n\n***\n\nb',
    '<u>a *b* **c** ***d***</u>',
    '***a** b* and *a **b***',
    'a \\< b, 2 \\* 3 \\= 6, \\~ \\_x\\_ \\`y\\` \\[z]',
    'A\\&B & c > d {e} → "f" (g) a/b #1',
    '1986\\. Det år',
    '\\# not a heading',
    '\\- not a list',
  ])('leaves %j alone', (md) => {
    expect(rewrite(md)).toBe(md);
  });

  it.each([
    ['- a\n+ b\n• c', '* a\n* b\n* c'],
    ['- a\n    - b', '* a\n  * b'],
    ['1) a\n2) b', '1. a\n2. b'],
    ['---', '***'],
    ['__a__ _b_', '**a** *b*'],
    ['**<u>a</u>**', '<u>**a**</u>'],
    ['|a|b|\n|:--|--:|\n|c|', '| a | b |\n| - | - |\n| c |   |'],
    ['text\n- a', 'text\n\n* a'],
    ['- - a\n- b', '* a\n* b'],
    ['## a ##', '## a'],
  ])('writes %j as %j', (md, out) => {
    expect(rewrite(md)).toBe(out);
    expect(rewrite(out)).toBe(out);
  });

  it('keeps the numbers of a list that does not begin at 1', () => {
    expect(rewrite('3. three\n4. four')).toBe('3\\. three\n\n4\\. four');
    expect(rewrite('1. a\n\ntext\n\n2. b')).toBe('1. a\n\ntext\n\n2\\. b');
  });

  it('joins wrapped lines, and starts a paragraph at a deliberate break', () => {
    expect(rewrite('one\ntwo\\\nthree  \nfour')).toBe(
      'one two\n\nthree\n\nfour',
    );
    expect(rewrite('- one\\\n  two')).toBe('* one\n  two');
  });

  it('keeps the words of links and drops images, code marks and HTML', () => {
    expect(
      rewrite(
        '[Luk 1](https://x.test) ![a](b.png)<b>c</b> `d` <https://e.test> <!-- f -->g<script src="x">h</script>',
      ),
    ).toBe('Luk 1 c d https://e.test gh');
    expect(rewrite('```\na\n```')).toBe('a');
  });

  it('keeps what only looks like markdown', () => {
    expect(rewrite('a <b og c> d')).toBe('a \\<b og c> d');
    expect(rewrite('2 * 3 * 4')).toBe('2 \\* 3 \\* 4');
    expect(rewrite('**never closed')).toBe('\\*\\*never closed');
    expect(rewrite('<u>never closed')).toBe('never closed');
    expect(rewrite('snake_case_word')).toBe('snake\\_case\\_word');
    expect(rewrite('x &amp; &lt;y')).toBe('x & \\<y');
  });

  it('moves a format off spaces and punctuation it could not be read back on', () => {
    expect(rewrite('**a** b**(c)**d')).toBe('**a** b(**c**)d');
    expect(rewrite('<u>a </u>b')).toBe('<u>a</u> b');
  });
});
