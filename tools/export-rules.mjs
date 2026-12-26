// Gera documentation/GAME_RULES.md a partir do catalogo real: as tabelas nunca divergem do jogo.
import { createRequire } from 'node:module'; import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url), { CATALOG: C, RESOURCE_NAME: R, UNIT, BUILDING, TECH, BIOME, ARTIFACT } = require('../shared');
const cost = (c) => Object.entries(c ?? {}).filter(([, n]) => n).map(([r, n]) => `${n} ${R[r].toLowerCase()}`).join(', ') || 'sem custo';
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const names = (list, map) => (list?.length ? list.map((x) => map[x]?.name ?? x).join(', ') : 'nenhum');
const dmg = { slash: 'corte', pierce: 'perfuração', blunt: 'impacto', siege: 'cerco', magic: 'mágico' }, armor = { light: 'leve', medium: 'média', heavy: 'pesada', structure: 'estrutura', beast: 'fera' };
const cat = { melee: 'infantaria', spear: 'lanças', ranged: 'atiradores', cavalry: 'cavalaria', siege: 'cerco', monster: 'monstro' }, area = { economy: 'Economia', military: 'Militar', defense: 'Defesa', knowledge: 'Conhecimento' };
const group = { admin: 'Administrativas', economy: 'Econômicas', military: 'Militares', defense: 'Defensivas', social: 'Sociais', special: 'Especiais' };
const md = `# Regras do THRONE

> Arquivo gerado por \`node tools/export-rules.mjs\` a partir de \`shared/src/content\`. Não edite à mão.
> Fórmulas de combate: [COMBAT_SYSTEM.md](COMBAT_SYSTEM.md).

## A rodada

Todos planejam ao mesmo tempo e em segredo. Quando todos confirmam, ou o relógio do servidor zera, a rodada é resolvida nesta ordem:

1. **Economia**: as ordens são pagas, a renda prevista entra e as tropas recebem.
2. **Espionagem**: os espiões agem antes de os exércitos partirem.
3. **Movimento e batalhas**: marchas, interceptações, emboscadas e cercos.
4. **Masmorras e eventos**.
5. **Consequências**: obras, feridos, população, moral, revoltas, tratados e condições de vitória.

A previsão de renda mostrada na tela usa a mesma função que resolve a rodada.

## Economia

- **Imposto**: população × alíquota × 0,75 de ouro, multiplicado pela moral. Acima de 15% derruba a moral; abaixo, melhora.
- **Administração**: cada reino governa 3 territórios mais o bônus de castelo, prefeitura e tecnologias. Cada território excedente tira 7% da arrecadação (mínimo de 40%).
- **Armazém**: 700 de cada recurso mais os bônus. Ouro tem quatro vezes esse limite.
- **Tropas**: guarnições custam 80% da manutenção; exércitos em campo custam 100%.
- **Fome e dívida**: cada rodada seguida pesa mais na moral. A partir da segunda há deserção, e a partir da segunda rodada de fome há mortes.

## Moral

| Moral | Estado |
|---|---|
| 90 a 100 | Excepcional |
| 70 a 89 | Satisfeita |
| 50 a 69 | Estável |
| 30 a 49 | Insatisfeita |
| 10 a 29 | Revoltosa |
| 0 a 9 | Colapso social |

A cada rodada a moral anda 35% do caminho até o valor-alvo, que soma impostos, cultura, fome, soldos atrasados, guerra, superlotação, ocupação e eventos. Moral baixa e pouca guarnição causam revoltas.

## Recursos

${table(['Recurso', 'Uso'], C.resources.map((r) => [r.name, r.desc]))}

## Biomas

${table(['Bioma', 'Marcha', 'Defesa', 'Emboscada', 'Cavalaria', 'Descrição'], C.biomes.filter((b) => b.id !== 'water').map((b) => [b.name, `×${b.moveCost}`, `+${Math.round(b.defense * 100)}%`, `${Math.round(b.ambush * 100)}%`, `×${b.cavalry}`, b.desc]))}

## Construções

O custo de cada nível é o do nível anterior multiplicado pelo crescimento da obra. Terras em cerco não constroem.

${Object.keys(group).map((g) => `### ${group[g]}\n\n${table(['Construção', 'Níveis', 'Custo inicial', 'Rodadas', 'Função'], C.buildings.filter((b) => b.category === g).map((b) => [b.name, b.maxLevel, cost(b.cost), b.rounds, b.desc]))}`).join('\n\n')}

O castelo evolui em cinco estágios visuais: ${BUILDING.castle.levelNames.join(', ')}.

## Unidades

${table(['Unidade', 'Tipo', 'Vida', 'Ataque', 'Defesa', 'Alcance', 'Velocidade', 'Dano', 'Armadura', 'Custo', 'Forte contra'], C.units.filter((u) => u.recruitable).map((u) => [u.name, cat[u.category], u.hp, u.attack, u.defense, u.range, u.speed, dmg[u.damageType], armor[u.armor], cost(u.cost), Object.entries(u.strongVs).map(([k, v]) => `${cat[k]} ×${v}`).join(', ') || 'nenhum']))}

### Monstros

${table(['Criatura', 'Vida', 'Ataque', 'Defesa', 'Descrição'], C.units.filter((u) => u.category === 'monster' || !u.recruitable).map((u) => [u.name, u.hp, u.attack, u.defense, u.desc]))}

## Marcha e suprimento

- A unidade mais lenta dita o ritmo; terreno, rios, clima e estação pesam.
- Terras amigas aceleram a marcha. Terras de quem está em paz com você são fechadas.
- Em guerra é possível atravessar terra inimiga sem muralha, castelo ou exército.
- Um exército está abastecido se houver caminho livre de até 3 passos até terra amiga. Sem isso gasta provisões e, depois, perde moral e homens.
- Portos ligam territórios amigos pelo mar.

## Tecnologias

${Object.keys(area).map((a) => `### ${area[a]}\n\n${table(['Tecnologia', 'Exige', 'Custo', 'Rodadas', 'Efeito'], C.techs.filter((t) => t.branch === a).map((t) => [t.name, names(t.requires, TECH), cost(t.cost), t.rounds, t.effectText]))}`).join('\n\n')}

## Diplomacia

${table(['Tratado', 'Descrição'], C.treaties.map((t) => [t.name, t.desc]))}

Atacar quem tem pacto com você é permitido: conta como **traição**, rompe os tratados, inicia a guerra e derruba sua reputação perante todos.

## Espionagem

${table(['Missão', 'Custo', 'Dificuldade', 'Efeito'], C.missions.map((m) => [m.name, cost(m.cost), `${Math.round(m.difficulty * 100)}%`, m.desc]))}

Um espião capturado vira prisioneiro: quem o prende pode executar, libertar ou negociar resgate.

## Masmorras

${table(['Masmorra', 'Biomas', 'Criaturas', 'Chefe', 'Artefatos possíveis'], C.dungeons.map((d) => [d.name, names(d.biomes, BIOME), names(d.monsters, UNIT), d.bossName, names(d.artifacts, ARTIFACT)]))}

## Artefatos

${table(['Artefato', 'Efeito', 'Duração'], C.artifacts.map((a) => [a.name, a.desc, a.rounds ? `${a.rounds} rodadas` : 'permanente']))}

## Características de generais

${table(['Característica', 'Descrição'], C.traits.map((t) => [t.name, t.desc]))}

## Eventos

${table(['Evento', 'Alcance', 'Efeito'], C.events.map((e) => [e.name, e.scope === 'world' ? 'mundo' : 'reino', e.desc]))}

## Vitória

A primeira condição ativa que alguém atingir encerra a partida. No limite de rodadas vence a maior pontuação.

${table(['Condição', 'Como'], C.victories.map((v) => [v.name, v.desc]))}

Pontuação final: territórios × 40 + prestígio × 1,5 + patrimônio × 0,08 + poder militar × 0,35 + diplomacia.

## Predefinições

${table(['Predefinição', 'Rodadas', 'Planejamento', 'Mapa', 'Descrição'], C.presets.map((p) => [p.name, p.config.rounds || 'sem limite', `${p.config.planningSeconds} s`, { small: 'pequeno', medium: 'médio', large: 'grande' }[p.config.mapSize], p.description]))}
`;
if (/undefined|NaN/.test(md)) throw new Error('GAME_RULES.md com campo ausente no catálogo: ' + md.split('\n').find((l) => /undefined|NaN/.test(l)));
writeFileSync('documentation/GAME_RULES.md', md); console.log('documentation/GAME_RULES.md', md.length);
