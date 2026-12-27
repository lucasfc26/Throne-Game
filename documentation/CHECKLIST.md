# Checklist

Situação em 26/12/2026, versão 0.2.0. ✔ pronto e testado, ◐ pronto com ressalva, ✘ não feito.

## Fases

| Fase | Situação | Evidência |
|---|---|---|
| 1. Fundação | ✔ | cliente Godot conectado ao NestJS com PostgreSQL, Prisma, Redis e Docker |
| 2. Lobby | ✔ | lista com salas abertas e em partida, senha, código, entrada rápida, IA, regras, predefinições; 19 testes |
| 3. Mundo | ✔ | seis biomas, rios, estradas, neblina de três estados; 2 a 8 reinos |
| 4. Economia | ✔ | sete recursos, 38 construções, moral, população; 8 testes |
| 5. Turnos | ✔ | ordens secretas, relógio do servidor, políticas para ausentes, reenvio automático de ordens e confirmação após queda |
| 6. Exércitos | ✔ | marcha, suprimento, interceptação, emboscada, generais |
| 7. Batalhas | ✔ | motor com seed, cerco em oito etapas, encenação fiel ao registro |
| 8. Diplomacia | ✔ | oito tratados, traição, vassalagem, espionagem, conversa |
| 9. Exploração | ✔ | sete masmorras, oito artefatos, 17 eventos |
| 10. Polimento | ◐ | arte, áudio, telas e lições da primeira partida prontos; falta ouvir a mixagem e balancear com pessoas |

## Critérios do primeiro protótipo

Todos os itens abaixo são exercidos por `npm run test:e2e`, com servidor real e dois processos do jogo, inclusive com o executável exportado.

✔ criar sala · ✔ dois jogadores · ✔ mesmo mapa · ✔ um reino para cada · ✔ recursos por rodada · ✔ três construções · ✔ três tropas · ✔ ordens simultâneas · ✔ mover exércitos · ✔ atacar outro reino · ✔ defender o castelo · ✔ batalha no servidor · ✔ assistir em pixel art · ✔ relatório · ✔ salvar · ✔ reconectar

◐ **Dois computadores diferentes.** O teste usa dois processos na mesma máquina, pela rede local do sistema. A partida entre dois PCs reais ainda precisa ser jogada.

## Testes

| Conjunto | Quantidade | Como rodar |
|---|---|---|
| Motor: economia, batalha, regras, sigilo, partidas de IA | 37 | `npm run test:engine` |
| Servidor: lobby, lista de salas, versão, produção simulada, turnos, partida, queda e volta com banco real | 40 | `npm run test -w server` |
| Fidelidade da batalha: soldados na tela iguais aos do registro | 9 batalhas | cena `client/tests/battle_check.tscn` |
| Botões reagem e lições do conselho avançam | 257 | cena `client/tests/map_hud_test.tscn` |
| Partida completa, com queda de cliente e do servidor | 1 | `npm run test:e2e` |
| Telas de salas e avisos: servidor fora, versão, senha, código, conta fora da loja | 6 clientes | `npm run test:screens` |

## Diferenças em relação ao pedido

- **Rotas** são calculadas no servidor. `NavigationServer2D` não é usado: rota é regra de jogo e o cliente não decide regras.
- **Animações** usam folhas de sprites desenhadas por código e `Tween`, sem `AnimationPlayer`. Dados estáticos vêm do servidor em JSON, não como `Resource`.
- **Módulos do servidor** são menos que os 19 sugeridos. Economia, militar, masmorras e afins são módulos do motor, que o servidor chama.
- **Unidades e construções** ficam no retrato da partida, não em tabelas próprias. Motivo em [ARCHITECTURE.md](ARCHITECTURE.md).
- **Navios** não existem como unidade; portos ligam territórios pelo mar.

## Pendências

- Jogar entre dois computadores reais.
- Ouvir música e efeitos e ajustar volumes. O áudio foi conferido só por medições.
- Balancear com jogadores humanos. Os números atuais vêm de simulações.
- Campanhas sem limite só com IA são longas: nas 6 simuladas por último, terminaram entre as rodadas 64 e 178.
- Medir desempenho em placas de vídeo fracas. Medido só em uma RTX 5060.
- Jogar a versão 0.2.0 pela loja, contra o servidor da VPS.
- Em telas de 1366x768, o conselho cobre parte do painel de obras.
