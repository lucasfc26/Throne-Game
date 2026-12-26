// Gera todos os assets visuais. Uso: node tools/art/build.mjs [units|world|ui]
const groups = { units: './units.mjs', world: './world.mjs', ui: './ui.mjs' };
const only = process.argv.slice(2);
for (const [name, file] of Object.entries(groups)) {
  if (only.length && !only.includes(name)) continue;
  const t = Date.now(); const m = await import(file); await m.build(); console.log(`arte/${name}: ${Date.now() - t} ms`);
}
