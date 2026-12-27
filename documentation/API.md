# API do servidor

Contrato em código: `shared/src/protocol.ts` (mensagens), `orders.ts` (ordens e diplomacia), `view.ts` (o que o jogador recebe). Tudo na mesma porta, 8787 por padrão.

## HTTP

| Rota | Corpo | Resposta |
|---|---|---|
| `POST /auth/register` | `{ name, password }` | `{ token, user }` |
| `POST /auth/login` | `{ name, password }` | `{ token, user }` |
| `POST /auth/guest` | `{ name }` | `{ token, user }` |
| `POST /auth/masel` | `{ token }` de lançamento da loja | `{ token, user }` |
| `GET /health` | | `{ status, version, protocol, storage, db, redis, uptime }` |
| `GET /metrics` | | métricas Prometheus; o nginx bloqueia o acesso externo |

Nome: 3 a 20 letras, números, espaço, ponto, hífen ou sublinhado. Senha: 6 a 72 caracteres. Com `MASEL_CLIENT_ID` definido, só `/auth/masel` funciona; as outras respondem `FORBIDDEN`. O token da loja vale poucos minutos: o cliente o troca uma vez e segue com o `token` recebido. `status` é `ok`, `degraded` (sem Redis) ou `error` (sem banco).

## WebSocket `/ws`

Cliente para servidor: `{ "id": "7", "seq": 7, "t": "order.submit", "d": { } }`

- `id` identifica o pedido e volta em `re`.
- `seq` cresce sempre na conexão. Valor repetido ou antigo é recusado com `REPLAY`.
- A primeira mensagem deve ser `auth`.

Cada pedido recebe uma única resposta: `{ "t": "ok", "d": { }, "re": "7" }` ou `{ "t": "error", "d": { "code", "message" }, "re": "7" }`.

### Pedidos

| Tipo | Dados | Observação |
|---|---|---|
| `auth` | `token, protocol` | devolve usuário, catálogo, partida e sala atuais; `protocol` diferente do servidor é recusado com `VERSION` |
| `ping` | | |
| `lobby.list` | | salas abertas e partidas com alguém jogando: nome, anfitrião, vagas, cadeado, situação, rodada e se é sua |
| `lobby.create` | `name, password, config` | |
| `lobby.join` | `code, password` | código de convite |
| `lobby.quick` | | entra na sala aberta mais cheia, sem senha; sem nenhuma, abre uma |
| `lobby.leave` | | |
| `lobby.config` | `config` | só o anfitrião |
| `lobby.identity` | `kingdomName, color, emblem` | cor única na sala |
| `lobby.ready` | `ready` | |
| `lobby.addBot`, `lobby.kick` | `difficulty` / `memberId` | só o anfitrião |
| `lobby.start` | | só o anfitrião, com todos prontos |
| `preset.list`, `preset.save`, `preset.delete` | | configurações salvas |
| `game.list`, `game.join`, `game.leave` | `gameId` em `join` | sair não abandona o reino |
| `game.abandon` | | entrega o reino à IA ou o encerra, conforme a sala |
| `order.submit` | `clientOrderId, order` | repetir a chave não duplica |
| `order.cancel` | `orderId` | devolve os recursos |
| `turn.confirm` | `confirmed`, `round?` | com `round`, é recusada (`WRONG_PHASE`) se a partida já estiver em outra rodada; assim o cliente pode reenviar depois de uma queda |
| `preview.march` | `order` | rota, rodadas, consumo e chance |
| `dip.action` | `action` | propor, responder, retirar, romper, guerra e outros |
| `battle.get`, `battle.list` | `battleId` | só batalhas que o reino pode ver |
| `report.get` | `round` | |
| `chat.send`, `chat.history` | `channel, to, text` | `lobby`, `global`, `private`, `alliance` |

### Mensagens do servidor

| Tipo | Quando |
|---|---|
| `lobby.state`, `lobby.closed` | mudanças na sala |
| `game.started` | a partida começou |
| `game.phase` | fase, tempo restante, quem confirmou e quem está conectado |
| `game.report` | fim da rodada; em seguida chegam mapa e estado |
| `game.map`, `game.state` | visão do reino, já filtrada pela neblina |
| `game.over` | resultado e placar |
| `chat.message` | conversa |
| `session.replaced` | a conta entrou em outro lugar |

### Códigos de erro

`BAD_MESSAGE`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `REPLAY`, `RATE_LIMIT`, `VERSION`, `WRONG_PHASE`, `INVALID_ORDER`, `INSUFFICIENT_RESOURCES`, `LOBBY_FULL`, `WRONG_PASSWORD`, `NOT_READY`, `CONFLICT`, `INTERNAL`. O campo `message` traz o texto para o jogador.

## Limites

Mensagem de até 32 KB, 25 por segundo com folga de 80, 10 mensagens de conversa a cada 10 segundos e 30 autenticações por minuto por IP. Ajustáveis por variáveis de ambiente em `server/src/core/config.ts`.
