// Exporta o catalogo para client/data (usado so por cenas de teste offline; em jogo o catalogo vem do servidor).
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs';
const { CATALOG } = createRequire(import.meta.url)('../shared'); mkdirSync('client/data', { recursive: true });
writeFileSync('client/data/catalog.json', JSON.stringify(CATALOG)); console.log('client/data/catalog.json');
