// Arte do mundo: terreno, decoracao, construcoes, fortaleza de batalha, masmorras e cenarios.
//
// terrain.json: { terrain, edges, shore, river, road, bridge, fog, fog_edge, water_large } -> { file, w, h, cols, rows }
//   terrain     linha = bioma (water, plains, forest, mountains, swamp, desert, snow); colunas = 8 variacoes.
//               agua: colunas 0-3 = animacao rasa, 4-7 = animacao profunda.
//   water_large opcional e mais bonita: bloco 64x64 (4x4 tiles, use x%4,y%4); coluna = quadro, linha 0 rasa / 1 profunda.
//   edges       franja do bioma da LINHA sobre o tile vizinho; coluna = mascara N1 E2 S4 W8 dos lados onde esta esse bioma;
//               16-19 = cantos NE, SE, SW, NW (so a diagonal pertence ao bioma).
//   edges_b     segundo jogo de franjas, mesmo formato; sortear entre edges e edges_b por tile quebra a repeticao.
//   deep_edge   opcional: agua funda avancando sobre o tile de agua RASA, mesma mascara (antes da shore).
//   shore       desenhada no tile de AGUA, mascara dos lados com terra; depois dela vem a franja do bioma de terra.
//   river/road  mascara de conexao; rio tem 4 linhas de animacao. bridge: 0 leste-oeste, 1 norte-sul (sobre o rio).
//   fog_edge    desenhada no tile VISIVEL, mascara dos lados com neblina.
const PARTS = ['tiles', 'decor', 'buildings', 'fort', 'dungeons', 'backgrounds'];
export async function build() {
  const only = (process.env.WORLD_ONLY || '').split(',').filter(Boolean), out = {};
  for (const p of PARTS) { if (only.length && !only.includes(p)) continue; const m = await import(`./world/${p}.mjs`); out[p] = m.build(); }
  if (process.env.WORLD_PREVIEW) { const s = await import('./world/scenes.mjs'); await s.previews(out); }
}
