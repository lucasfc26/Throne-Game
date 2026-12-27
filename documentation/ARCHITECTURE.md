# Arquitetura

```
client/  Godot 4.8 (GDScript)      desenha, toca som, envia intenções
   │  HTTP /auth/*   WebSocket /ws
server/  NestJS + TypeScript       autentica, valida, agenda, grava, filtra
   │  chamadas de função
engine/  TypeScript puro           regras, economia, combate, IA, visão
   │  tipos e dados
shared/  contratos zod + catálogo  configuração, ordens, protocolo, conteúdo
```

PostgreSQL é a fonte durável. Redis guarda dados temporários: relógio da fase, presença e cache.

## Decisões

### 1. O motor é um pacote separado e puro
`engine/` não acessa rede, banco, relógio nem `Math.random`. Recebe um estado serializável em JSON e o transforma. Por isso é testável sem infraestrutura e a mesma rodada pode ser refeita. A aleatoriedade vem de um gerador com seed e contador guardados no estado.

### 2. O estado da partida é um documento, com projeções relacionais
A rodada altera quase tudo ao mesmo tempo. Gravar o `GameState` inteiro em uma transação evita estados parciais. O banco guarda também linhas próprias de reinos, posse de territórios, tratados, batalhas, relatórios, ordens e auditoria, para histórico e consulta.

Consequência: consultas finas sobre tropas e construções passam pelo documento, não por tabelas dedicadas.

### 3. Grava primeiro, confirma depois
Toda ordem é aplicada numa cópia, escrita em um diário e só então vira o estado oficial. Se o servidor cair, a partida volta do último retrato mais o diário. Uma ordem confirmada ao jogador não se perde.

### 4. Uma fila por partida
Ordens, diplomacia, relógio e resolução de uma mesma partida passam por uma fila serial. Não há corrida entre a última ordem e o fim do tempo.

### 5. Segredo por construção
O estado completo nunca sai do servidor. `projectView`, `projectMap` e `projectReport` montam o que cada reino pode saber. Territórios nunca vistos não aparecem na resposta, e guarnições inimigas chegam como estimativa em palavras. Um cliente adulterado não tem o que revelar.

### 6. O cliente não calcula regras
Custos, bloqueios com motivo, previsão de renda e chance de batalha chegam prontos. A previsão usa a mesma função que resolve a rodada, então as duas não divergem.

### 7. A batalha é um registro, não um vídeo
O servidor envia quadros com contagens e ações. O cliente coreografa os soldados para respeitar cada contagem. Rever, pausar e acelerar são locais. Ver [COMBAT_SYSTEM.md](COMBAT_SYSTEM.md).

### 8. Arte e áudio são gerados por código
`tools/art` e `tools/audio` desenham e sintetizam tudo de forma determinística, sem imagens nem sons de terceiros. A paleta é única. A cor do reino é uma rampa magenta trocada por shader. Para substituir um sprite por arte feita à mão, basta manter o tamanho e o manifesto em `client/assets/manifest`.

### 9. Só existe jogo pelo servidor
O cliente não tem motor, não hospeda e não escolhe endereço: o jogo distribuído só conhece o servidor oficial. Até o treino contra a máquina é uma sala do servidor. `--server=` vale apenas pelo editor e no executável de teste. Cliente e servidor trocam `PROTOCOL_VERSION` ao conectar; suba o número em `shared/src/protocol.ts` e em `client/autoload/net.gd` quando deixarem de se entender.

## Uma rodada, de ponta a ponta

1. O servidor abre o planejamento, grava o prazo e avisa os clientes.
2. O jogador envia `order.submit` com um identificador próprio. Repetir o envio não duplica a ordem.
3. O motor valida posse, custo, tropas e fase, e reserva os recursos.
4. Quando todos confirmam ou o prazo vence, as IAs planejam e o motor resolve a rodada.
5. Estado, relatórios, batalhas e histórico são gravados em uma transação.
6. Cada jogador recebe o próprio relatório, mapa e estado.

Se a gravação falhar, a rodada não avança e é tentada outra vez. Se as ordens derrubarem o motor, a rodada é resolvida sem elas e o erro é registrado.

## Segurança

- Em produção a identidade vem da loja: o servidor valida o token de lançamento e recusa outras formas de entrar.
- Senhas com bcrypt; sessão por JWT. Em produção, um segredo ausente ou fraco impede a partida do servidor.
- Toda mensagem é validada por zod em modo estrito e tem limite de tamanho e de frequência.
- Cada mensagem traz número de sequência crescente; repetições são recusadas.
- O reino vem da sessão, nunca da mensagem.
- Ações sensíveis vão para o registro de auditoria.

## Quedas e abandono

O estado permanece no servidor. Ao reconectar, o cliente recebe a situação atual e as ordens já dadas. Após três rodadas ausente, se a sala permitir, a IA assume até o jogador voltar.

## Limites conhecidos

- Uma partida vive em um processo. Para várias instâncias é preciso rotear cada partida sempre ao mesmo servidor.
- A IA joga com as mesmas regras e a mesma neblina, sem bônus. Recruta só o excedente da população, troca quantidade por tropas de elite quando sobra ouro e, com um único rival restante numa partida sem limite de rodadas, rompe os pactos e vai à guerra.

## Onde mexer

| Quero mudar | Arquivo |
|---|---|
| Custos, unidades, construções, tecnologias, eventos | `shared/src/content/` |
| Regras da rodada | `engine/src/round.ts`, `economy.ts`, `warfare.ts` |
| Combate | `engine/src/battle.ts` |
| O que cada jogador vê | `engine/src/projection.ts`, `vision.ts` |
| Inteligência artificial | `engine/src/bots.ts` |
| Fases e relógio | `server/src/game/turn-manager.ts` |
| Telas | `client/scenes/`, `client/scripts/` |
| Sprites e sons | `tools/art/`, `tools/audio/` |

Depois de mudar o conteúdo, rode `npm run build:core`, `npm run export:catalog` e `npm run export:rules`.
