// Interface: fontes, molduras (nine-patch), icones, logo, cursores e icone da janela.
import { buildFonts } from './ui/fonts.mjs';
import { buildPanels } from './ui/panels.mjs';
import { buildIcons } from './ui/icons.mjs';
import { buildCursors, buildLogo, buildWindowIcon } from './ui/logo.mjs';
export function build() {
  buildFonts(); const icons = buildIcons(), cursors = buildCursors();
  buildPanels({ logo: [buildLogo()], ...Object.fromEntries(Object.entries(cursors).map(([id, cv]) => [id, [cv.scale(2), { hotspot: [2, 2] }]])) });
  buildWindowIcon(icons.crown);
}
