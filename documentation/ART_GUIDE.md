# Guia de arte do THRONE

Tudo é gerado por código em `tools/art/` (Node puro, sem dependências): arte original, reproduzível e versionada. `node tools/art/build.mjs [grupo]`.

## Regras de estilo (obrigatórias para todos os sprites)
- Pixel art 2D, visão 3/4 frontal ("top-down RPG"): vê-se a frente e um pouco do topo. Personagens de lado olhando para a DIREITA.
- Luz do canto superior ESQUERDO. Sombra de contato: elipse `#0B0F18` com alfa ~90, deslocada para baixo/direita.
- Contorno seletivo escuro `#1A1420` (externo); contornos internos usam o tom escuro do próprio material. Nada de preto puro.
- Rampas de 4-5 tons por material com desvio de matiz (sombras puxam para azul/roxo, luzes para amarelo). Use `RAMP` de `lib.mjs`.
- Sem antialias contra o fundo: alfa 0 ou 255, exceto sombras e efeitos (fumaça, magia).
- Textura legível: pedra com blocos, madeira com veios, telhas em fileiras, metal com brilho pontual. Nada de retângulos chapados.
- Dithering só em grandes superfícies (céu, água, encostas).
- Paleta-base: noite #151C2B, ardosia #202B3D, aço #303D50, ouro #D9A441, madeira #65452F, pedra #777B80, mata #456B49, água #345D83, guerra #A83D3D, esmeralda #4E9868, marfim #E8DCC0, texto2 #AAB3C0.

## Cor de equipe
Pixels de tecido/estandarte/escudo usam a rampa-chave `TEAM` (5 tons magenta exatos): `#330033 #660066 #990099 #CC00CC #FF00FF`. O shader `client/shaders/team_color.gdshader` troca pela cor do reino. Nenhum outro pixel pode usar magenta puro (R==B, G==0).

## Manifesto
Cada script grava seus PNGs em `client/assets/...` e um JSON em `client/assets/manifest/<grupo>.json`. Formatos:

`units.json`: `{ "<unitId>": { "file":"res://assets/sprites/units/<id>.png", "w":32,"h":32, "foot":[16,29], "anims": { "idle":{"row":0,"frames":4,"fps":5,"loop":true}, "walk":…, "run":…, "attack":{…,"loop":false,"hit":3}, "defend":…, "hit":…, "death":…, "victory":… } } }` (`foot` = ponto de apoio no chão; `hit` = quadro do impacto/disparo)

`characters.json`: igual a units (rei, rainha, conselheiros, aldeões, mercador, ferreiro, agricultor, espião, sacerdote…), com `idle`/`walk`/`work`.

`portraits.json`: `{ "file":…, "size":48, "cols":8, "generals":[0..23], "king":24, "queen":25, "advisor_economy":26, "advisor_war":27, "advisor_diplomacy":28, "advisor_arcane":29, "spy":30, "merchant":31 }` (atlas em grade)

`effects.json`: `{ "<id>": { "file":…, "w":…,"h":…, "frames":n, "fps":n, "loop":bool, "pivot":[x,y] } }` tira horizontal. ids: fire, smoke, explosion, spark, dust, magic, impact, blood, arrow (1), bolt (1), stone_shot (4, gira), fireball, debris, slash, heal, rain_drop, snow_flake, flag (4, cor de equipe), rubble.

`terrain.json`: ver `tools/art/world.mjs`. Atlas 16x16 `tiles/terrain.png`: linha = índice do bioma (water, plains, forest, mountains, swamp, desert, snow), colunas 0-7 variações (água: 0-3 = quadros de animação rasa, 4-7 = profunda). `tiles/edges.png`: mesma linha por bioma, colunas 0-15 = franja transparente avançando sobre o vizinho com máscara N=1,E=2,S=4,W=8 (lados em que o vizinho é ESTE bioma), 16-19 = cantos internos NE,SE,SW,NW. `tiles/shore.png`: idem para margem terra->água (colunas 0-19, uma linha). `tiles/river.png` e `tiles/road.png`: 16 colunas por máscara de conexão N=1,E=2,S=4,W=8 (rio: 4 linhas de animação). `tiles/bridge.png`: 0 horizontal, 1 vertical. `fog.png`: 16x16 x 8 variações de pergaminho/nuvem para o desconhecido; `fog_edge.png` 20 colunas como edges.
`decor.json`: `{ "<id>": { "file":…, "x":…,"y":…,"w":…,"h":…, "foot":[x,y], "biomes":["forest"], "weight":n, "frames":1 } }` (árvores, rochas, cactos, juncos, montanhas grandes 48x48, animais, oásis, ruínas).

`buildings.json`: `{ "<buildingId>": { "file":…, "w":48,"h":48, "foot":[x,y], "levels":n, "rows": ["idle0","idle1","idle2","idle3","damaged","destroyed"] } }`: coluna = nível visual (1..levels), linha = estado. Mais `"construction"` (4 colunas de andaime), `"village"` (4 estágios), `"camp"`, `"tent"`.
`fort.json`: peças para a batalha: wall (4 níveis x 3 danos, 32x48 ladrilhável na horizontal), tower, gate (fechado/danificado/quebrado), moat, stairs, castle_battle (5 níveis x 3 danos, ~128x128), tree_line etc., no formato `{ "<id>": { file,x,y,w,h } }` ou com cols/rows.
`dungeons.json`: ícones 48x48 dos 7 tipos + `cleared`.
`ui.json`: `{ "<id>": { "file":…, "x","y","w","h", "margin":[l,t,r,b] } }` para nine-patch; `icons.json`: `{ "<id>": { "file":…, "x","y","w","h" } }`.
`backgrounds.json`: camadas de parallax `{ "<cena>": [ { "file":…, "speed":0.1, "y":0 } ] }` base 960x540.
