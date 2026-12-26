// Monta as fontes bitmap (BMFont .fnt texto + PNG) a partir dos desenhos em texto.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ASSETS, Canvas, png, rgb } from '../lib.mjs';
import { BODY, BODY_ACCENT, BOLD } from './font_body.mjs';
import { TITLE, TITLE_ACCENT } from './font_title.mjs';

const parse = (text) => {
  const out = new Map(); let cur = null;
  for (const line of text.split('\n')) {
    const m = /^=(.) (-?\d+)$/u.exec(line);
    if (m) out.set(m[1], (cur = { top: +m[2], rows: [] })); else if (line && cur) cur.rows.push(line);
  }
  for (const [ch, g] of out) { g.w = g.rows[0].length; for (const r of g.rows) if (r.length !== g.w || /[^#.]/.test(r)) throw new Error(`glifo ${ch}: linha "${r}" != ${g.w}`); }
  return out;
};
const cell = (g, x, y) => g.rows[y]?.[x] === '#';
const embolden = (g) => ({ top: g.top, w: g.w + 1, rows: g.rows.map((r, y) => Array.from({ length: g.w + 1 }, (_, x) => (cell(g, x, y) || cell(g, x - 1, y) ? '#' : '.')).join('')) });
/** coluna media dos pixels acesos nas duas primeiras linhas da letra, para centrar o acento */
const middle = (g) => { let a = 99, b = 0; g.rows.forEach((r) => [...r].forEach((c, x) => { if (c === '#') { a = Math.min(a, x); b = Math.max(b, x); } })); return (a + b + 1) / 2; };
function join2(g, acc, top, dx = 0) {
  const aw = acc[0].length, ax = Math.round(middle(g) - aw / 2 + dx + 0.01), x0 = Math.min(0, ax), w = Math.max(g.w, ax + aw) - x0;
  const t = Math.min(g.top, top), b = Math.max(g.top + g.rows.length, top + acc.length), rows = [];
  for (let y = t; y < b; y++) { let r = ''; for (let x = x0; x < x0 + w; x++) r += cell(g, x, y - g.top) || acc[y - top]?.[x - ax] === '#' ? '#' : '.'; rows.push(r); }
  return { top: t, w, rows, xoff: x0, adv: g.w };
}
const ACC = { '\u0300': 'grave', '\u0301': 'acute', '\u0302': 'circ', '\u0303': 'tilde', '\u0308': 'uml', '\u0327': 'ced' };
function complete(glyphs, accents, { base, capTop, lowTop, cedTop }) {
  for (const ch of 'ÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜàáâãäçèéêëìíîïñòóôõöùúûü') {
    const [letter, mark] = ch.normalize('NFD'), kind = ACC[mark], acc = accents[kind];
    const g = glyphs.get(letter === 'i' ? 'ı' : letter), low = letter === letter.toLowerCase();
    glyphs.set(ch, join2(g, acc, kind === 'ced' ? cedTop : (low ? lowTop : capTop) - acc.length));
  }
  return glyphs;
}

export const FONTS = {};
function emit(name, glyphs, m) {
  const list = [...glyphs].filter(([c]) => c !== 'ı').sort((a, b) => a[0].codePointAt(0) - b[0].codePointAt(0));
  const W = m.sheet, place = []; let x = 1, y = 1, rh = 0;
  for (const [ch, g] of list) { const h = g.rows.length; if (x + g.w + 1 > W) { x = 1; y += rh + 1; rh = 0; } place.push([ch, g, x, y]); x += g.w + 1; rh = Math.max(rh, h); }
  const H = Math.ceil((y + rh + 1) / 8) * 8, cv = new Canvas(W, H);
  const chars = new Map([[' ', { x: 0, y: 0, w: 0, h: 0, xo: 0, yo: 0, adv: m.space }], ['\u00a0', { x: 0, y: 0, w: 0, h: 0, xo: 0, yo: 0, adv: m.space }]]);
  for (const [ch, g, gx, gy] of place) {
    g.rows.forEach((r, j) => [...r].forEach((c, i) => c === '#' && cv.set(gx + i, gy + j, '#FFFFFF')));
    chars.set(ch, { x: gx, y: gy, w: g.w, h: g.rows.length, xo: g.xoff ?? 0, yo: m.base - m.cap + g.top, adv: (g.adv ?? g.w) + (m.gap ?? 1) });
  }
  const pairs = (m.kern ?? []).flatMap(([l, r, k]) => [...l].flatMap((a) => [...r].map((b) => [a, b, k])));
  const dir = join(ASSETS, 'fonts'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, `${name}.png`), png(cv));
  const o = [`info face="${name}" size=${m.size} bold=${m.bold ? 1 : 0} italic=0 charset="" unicode=1 stretchH=100 smooth=0 aa=1 padding=0,0,0,0 spacing=1,1`,
    `common lineHeight=${m.line} base=${m.base} scaleW=${W} scaleH=${H} pages=1 packed=0`, `page id=0 file="${name}.png"`, `chars count=${chars.size}`];
  for (const [ch, c] of [...chars].sort((a, b) => a[0].codePointAt(0) - b[0].codePointAt(0))) o.push(`char id=${ch.codePointAt(0)} x=${c.x} y=${c.y} width=${c.w} height=${c.h} xoffset=${c.xo} yoffset=${c.yo} xadvance=${c.adv} page=0 chnl=15`);
  if (pairs.length) { o.push(`kernings count=${pairs.length}`); for (const [a, b, k] of pairs) o.push(`kerning first=${a.codePointAt(0)} second=${b.codePointAt(0)} amount=${k}`); }
  writeFileSync(join(dir, `${name}.fnt`), o.join('\n') + '\n');
  FONTS[name] = { cv, chars, kern: new Map(pairs.map(([a, b, k]) => [a + b, k])), ...m };
}
const layout = (f, s, fn) => { let x = 0, prev = ''; for (const ch of s) { const c = f.chars.get(ch); if (!c) throw new Error(`${ch} ausente`); x += f.kern.get(prev + ch) ?? 0; fn?.(c, x); x += c.adv; prev = ch; } return x; };
export const textWidth = (font, s) => layout(FONTS[font], s) - (FONTS[font].gap ?? 1);
/** escreve texto numa tela (x,y = topo da linha) */
export function text(cv, x, y, s, color = '#E8DCC0', font = 'throne_body') {
  const f = FONTS[font], c = rgb(color);
  s.split('\n').forEach((line, i) => layout(f, line, (g, gx) => { for (let j = 0; j < g.h; j++) for (let k = 0; k < g.w; k++) if (f.cv.alpha(g.x + k, g.y + j)) cv.set(x + gx + g.xo + k, y + i * f.line + g.yo + j, c); }));
  return cv;
}
export function buildFonts() {
  const body = parse(BODY), bold = new Map([...body].map(([c, g]) => [c, embolden(g)]));
  for (const [c, g] of parse(BOLD)) bold.set(c, g);
  const b = { base: 10, cap: 7, capTop: -1, lowTop: 1, cedTop: 7, line: 13, size: 10, space: 3, sheet: 128 };
  emit('throne_body', complete(body, BODY_ACCENT, b), b);
  const thick = Object.fromEntries(Object.entries(BODY_ACCENT).map(([k, rows]) => [k, embolden({ top: 0, w: rows[0].length, rows }).rows]));
  emit('throne_body_bold', complete(bold, { ...thick, uml: ['##.##'], circ: ['.##.', '#..#'], tilde: ['.##.#', '#.##.'] }, b), { ...b, bold: true });
  const t = { base: 16, cap: 12, capTop: -1, lowTop: 3, cedTop: 12, line: 21, size: 16, space: 4, sheet: 256 };
  emit('throne_title', complete(parse(TITLE), TITLE_ACCENT, t), t);
}
