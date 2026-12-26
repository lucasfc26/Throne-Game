// Folhas de conferencia visual em .tools/preview/ui_*.png. Uso: node tools/art/ui/sheets.mjs [nome]
import { Canvas, hex, preview } from '../lib.mjs';
import { build } from '../ui.mjs';
import { text, textWidth } from './fonts.mjs';
import { nine, out as panels } from './panels.mjs';
import { icons } from './icons.mjs';
import { buildCursors, buildLogo, buildWindowIcon } from './logo.mjs';
build();
const want = process.argv.slice(2), on = (n) => !want.length || want.includes(n);
const PAN = 'Luís argüia à Júlia que «brações, fé, chá,\nóxido, pôr, zângão» eram palavras do português.';
if (on('font')) {
  const cv = new Canvas(400, 330);
  const all = (f, y) => { const cs = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...'abcdefghijklmnopqrstuvwxyz', ...'0123456789!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~', ...'ÀÁÂÃÇÉÊÍÓÔÕÚÜàáâãçéêíóôõúü', ...'º ª « » “ ” ‘ ’ – — … • × ÷ ± ° → ← ↑ ↓ § ·']; let l = '', out = []; for (const c of cs) { if (textWidth(f, l + c) > 385) { out.push(l); l = ''; } l += c; } out.push(l); text(cv, 6, y, out.join('\n'), '#E8DCC0', f); return y; };
  all('throne_body', 2); text(cv, 6, 42, PAN + ' ÀÉÎÕÜÇ Água Órgão Índio Êxito 1.250 → +35%', '#E8DCC0');
  all('throne_body_bold', 72); text(cv, 6, 112, PAN, '#D9A441', 'throne_body_bold');
  all('throne_title', 145); text(cv, 6, 234, 'Luís argüia à Júlia que «brações, fé, chá,\nóxido, pôr, zângão» são do português.\nConstrução do Reino  AÇÃO  ÊXITO\nBatalha pelo Trono  Turno 12/40', '#E3B24A', 'throne_title');
  preview('ui_font', cv, 3, '#202B3D');
}
const UIP = panels;
if (on('panels')) {
  const cv = new Canvas(480, 330); let x = 4;
  for (const id of ['panel_wood', 'panel_stone', 'panel_parchment', 'panel_dark']) { nine(cv, id, x, 4, 112, 90); text(cv, x + 18, 18, id, id.includes('parch') ? '#3A2620' : '#E8DCC0'); x += 118; }
  let y = 100; for (const k of ['normal', 'primary', 'danger', 'flat']) { x = 4; for (const s of ['normal', 'hover', 'pressed', 'disabled']) { nine(cv, `button_${k}_${s}`, x, y, 84, 24); text(cv, x + 16, y + 4 + (s === 'pressed' ? 1 : 0), 'Construir', k === 'primary' && s !== 'disabled' ? '#3A2620' : s === 'disabled' ? '#6C7380' : '#E8DCC0', 'throne_body_bold'); x += 88; } y += 27; }
  nine(cv, 'title_ribbon', 4, 212, 180, 32); text(cv, 48, 214, 'Conselho', '#FBE28C', 'throne_title'); nine(cv, 'title_ribbon_team', 190, 212, 96, 32);
  nine(cv, 'tab_active', 290, 214, 50, 24); nine(cv, 'tab', 340, 214, 50, 24); text(cv, 300, 221, 'Reino', '#FBE28C'); text(cv, 350, 223, 'Guerra', '#AAB3C0');
  nine(cv, 'slot', 360, 100, 28, 28); nine(cv, 'slot_active', 392, 100, 28, 28); nine(cv, 'slot', 424, 100, 36, 36); nine(cv, 'tooltip', 360, 142, 110, 30); text(cv, 368, 149, 'Custa 40 de ouro'); nine(cv, 'input_field', 360, 176, 110, 20); nine(cv, 'input_focus', 360, 198, 60, 16); text(cv, 368, 179, 'Nome do reino', '#AAB3C0');
  nine(cv, 'hud_top', 4, 248, 220, 40); nine(cv, 'hud_bottom', 4, 290, 220, 40); nine(cv, 'hud_side', 228, 248, 40, 80); nine(cv, 'notification', 274, 248, 120, 34); text(cv, 292, 257, 'Turno 12 começou', '#3A2620'); nine(cv, 'notification', 274, 286, 80, 26);
  nine(cv, 'scrollbar_track', 400, 230, 10, 80); nine(cv, 'scrollbar_grabber', 400, 240, 10, 34); nine(cv, 'scrollbar_grabber_hover', 412, 240, 10, 26); nine(cv, 'slider_track', 360, 290, 36, 8);
  nine(cv, 'slider_track', 280, 318, 100, 8); nine(cv, 'slider_fill', 280, 318, 50, 8); cv.draw(UIP.slider_knob.cv, 324, 314).draw(UIP.slider_knob_hover.cv, 344, 314);
  nine(cv, 'progress_frame', 430, 230, 46, 12); nine(cv, 'progress_fill', 432, 232, 28, 8); let cx = 428; for (const c of ['off', 'on', 'on_hover']) { cv.draw(UIP[`checkbox_${c}`].cv, cx, 248); cx += 17; }
  nine(cv, 'separator', 390, 318, 86, 7); nine(cv, 'badge', 430, 270, 14, 14); nine(cv, 'badge', 446, 270, 22, 14); nine(cv, 'frame_gold', 434, 288, 32, 28);
  preview('ui_panels', cv, 3, '#4B5A52');
}
const IC = icons;
const icoSheet = (name, list, n, cols, k, label = true) => {
  const cw = n + 4, ch = n + 4, rows = Math.ceil(list.length / cols), cv = new Canvas(cols * cw, rows * ch * 2); cv.rect(0, 0, cv.w, rows * ch, '#202B3D').rect(0, rows * ch, cv.w, rows * ch, '#EADBB4');
  list.forEach((id, i) => { const x = (i % cols) * cw + 2, y = Math.floor(i / cols) * ch + 2; for (const o of [0, rows * ch]) cv.draw(IC[id].tint(), x, y + o); }); void label; preview(name, cv, k);
  console.log(name, list.map((id, i) => (i % cols === 0 ? `\n${i / cols}: ` : '') + id).join(' '));
};
const by = (n) => Object.keys(IC).filter((k) => IC[k].w === n);
if (on('i16')) { const l = by(16), h = 60; for (let i = 0; i * h < l.length; i++) icoSheet(`ui_icons16_${i}`, l.slice(i * h, i * h + h), 16, 12, 5); }
if (on('i24')) { const l = by(24), h = 30; for (let i = 0; i * h < l.length; i++) icoSheet(`ui_icons24_${i}`, l.slice(i * h, i * h + h), 24, 10, 5); }
if (on('i32')) icoSheet('ui_icons32', by(32), 32, 8, 5);
if (on('logo')) {
  const l = buildLogo(), cu = buildCursors(), ic = buildWindowIcon(IC.crown), cv = new Canvas(440, 240); cv.rect(220, 150, 220, 90, '#EADBB4'); cv.draw(l, 10, 2); let x = 10; for (const s of [0, 1]) { x = 10 + s * 220; for (const c of Object.values(cu)) { cv.draw(c, x, 155); x += 30; } } cv.draw(ic.big, 110, 160).draw(ic.big, 330, 160).draw(ic.small, 184, 160);
  preview('ui_logo', cv, 3, '#1B2536');
}
if (on('mock')) {
  // painel completo na base 960x540, para julgar o conjunto
  const cv = new Canvas(560, 330), T = (x, y, s, c, f) => text(cv, x, y, s, c, f), ico = (id, x, y) => cv.draw(IC[id].tint(), x, y);
  cv.dither(0, 0, 560, 330, '#3A5A38', '#4F7543', 0.5); nine(cv, 'hud_top', 0, 0, 560, 38);
  let x = 10; for (const [r, v] of [['gold', '1.250'], ['wood', '480'], ['stone', '310'], ['iron', '96'], ['food', '720'], ['arcane', '18'], ['influence', '42']]) { ico(r, x, 5); T(x + 19, 7, v, '#E8DCC0', 'throne_body_bold'); x += 68; } ico('clock', 490, 5); T(509, 7, '01:24', '#FBE28C', 'throne_body_bold');
  nine(cv, 'panel_wood', 10, 50, 330, 236); nine(cv, 'title_ribbon', 65, 38, 220, 32); const tt = 'Quartel do Reino'; T(65 + Math.round((220 - textWidth('throne_title', tt)) / 2), 42, tt, '#FBE28C', 'throne_title');
  for (const [i, t] of ['Recrutar', 'Generais', 'Exércitos'].entries()) { nine(cv, i ? 'tab' : 'tab_active', 26 + i * 72, 74, 70, 24); T(26 + i * 72 + Math.round((70 - textWidth('throne_body', t)) / 2), i ? 83 : 81, t, i ? '#AAB3C0' : '#FBE28C'); }
  nine(cv, 'panel_dark', 24, 97, 302, 142);
  [['unit_infantry', 'Infantaria', 'Escudo firme e lança curta.', '60', '20'], ['unit_archer', 'Arqueiros', 'Alcance longo, defesa frágil.', '45', '35'], ['unit_knight', 'Cavaleiros', 'Carga devastadora na planície.', '180', '10']].forEach(([u, n, d, g, w], i) => { const y = 103 + i * 44; nine(cv, i === 1 ? 'slot_active' : 'slot', 32, y, 34, 34); ico(u, 37, y + 5); T(74, y + 1, n, '#E3B24A', 'throne_body_bold'); T(74, y + 14, d, '#AAB3C0'); ico('gold', 224, y - 2); T(242, y, g); ico('wood', 224, y + 14); T(242, y + 16, w); nine(cv, `button_${i === 1 ? 'primary' : 'normal'}_normal`, 268, y + 6, 52, 24); T(275, y + 10, 'Treinar', i === 1 ? '#3A2620' : '#E8DCC0'); if (i < 2) nine(cv, 'separator', 74, y + 35, 240, 7); });
  nine(cv, 'button_danger_normal', 26, 246, 84, 24); T(38, 250, 'Dispensar', '#F1E5C6', 'throne_body_bold'); nine(cv, 'button_normal_hover', 238, 246, 86, 24); ico('hammer', 246, 248); T(265, 250, 'Construir'); nine(cv, 'progress_frame', 120, 252, 108, 12); const pf = new Canvas(62, 8); nine(pf, 'progress_fill', 0, 0, 62, 8); const g = hex('#4E9868'); cv.draw(pf.map((p) => [(p[0] * g[0]) / 255, (p[1] * g[1]) / 255, (p[2] * g[2]) / 255, 255]), 122, 254);
  nine(cv, 'panel_parchment', 356, 50, 192, 130); T(374, 62, 'Tratado de Paz', '#5E2529', 'throne_title'); T(374, 86, 'O reino de Águia Dourada\npropõe três turnos de trégua\ne 120 de ouro por ano.', '#3A2620'); ico('emblem_eagle', 374, 130); nine(cv, 'button_primary_normal', 414, 140, 58, 24); T(425, 144, 'Aceitar', '#3A2620', 'throne_body_bold'); nine(cv, 'button_normal_normal', 474, 140, 58, 24); T(485, 144, 'Recusar', '#E8DCC0');
  nine(cv, 'panel_stone', 356, 190, 192, 100); T(372, 200, 'Reputação', '#E3B24A', 'throne_title'); ['strategy_hold', 'trait_inspiring', 'spy_steal', 'happiness', 'morale', 'prestige', 'war', 'peace'].forEach((id, i) => { nine(cv, 'slot', 370 + (i % 4) * 42, 224 + (i >> 2) * 28, 26, 26); ico(id, 375 + (i % 4) * 42, 229 + (i >> 2) * 28); });
  nine(cv, 'hud_bottom', 0, 294, 560, 36); nine(cv, 'notification', 180, 292, 200, 34); T(200, 302, 'O dragão Vharok sobrevoa o norte!', '#3A2620');
  preview('ui_mock', cv, 3);
}
