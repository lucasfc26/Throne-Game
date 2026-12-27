# THRONE

Estratégia medieval multiplayer em pixel art, para 2 a 8 jogadores. Todos planejam em segredo, a rodada se resolve no servidor e as batalhas são encenadas na tela.

## Jogar

Todos jogam no servidor oficial, `https://games.maselcorp.com.br/throne`. Ninguém hospeda partida no próprio computador, e o jogo não tem campo de endereço.

1. Abra o THRONE pela MaselCorp Games. A conta da loja entra sozinha.
2. **Jogar** mostra as salas do servidor: nome, anfitrião, regras, vagas, cadeado e se já estão em partida. A lista se atualiza sozinha.
3. Entre em uma sala da lista ou por código, use a **Entrada rápida** ou **Criar sala**, com ou sem senha. O anfitrião pode preencher vagas com a máquina.
4. **Treinar contra a máquina** abre no servidor uma sala com três reinos da IA, sem relógio. Na primeira partida, o conselho ensina os comandos; depois ele fica em Menu, Lições do conselho.

Quem sai no meio volta pelo botão **Voltar** da lista ou por **Continuar**, no menu.

## Desenvolver

```powershell
npm install
```
```powershell
npm run dev:server
```

O servidor de desenvolvimento atende só neste computador, em `http://127.0.0.1:8787`. Com o Docker aberto ele guarda as partidas; sem Docker, funciona em memória. Abra a pasta `client/` no Godot 4.8 e rode o jogo: pelo editor ele conecta nesse servidor e pede um nome em vez da conta da loja.

Para um segundo jogador, ou outro endereço (só vale pelo editor e no executável de teste):

```powershell
.\.tools\godot\Godot_v4.8-stable_win64_console.exe --path client -- --profile=segundo --server=http://127.0.0.1:8787
```

| Comando | O que faz |
|---|---|
| `npm run dev:server` | compila e sobe o servidor de desenvolvimento |
| `npm test` | testes do motor e do servidor |
| `npm run test:e2e` | partida inteira com dois clientes Godot, como em produção |
| `npm run test:screens` | telas de salas e avisos de erro, com seis clientes |
| `npm run export:game` | gera `build/THRONE.exe` |
| `npm run art`, `npm run audio` | redesenham sprites e sons |
| `npm run export:catalog`, `npm run export:rules` | atualizam o catálogo do cliente e as regras |

Neste computador o editor do Godot está em `.tools/godot/`, fora do controle de versão.

## Documentação

- [GDD.md](documentation/GDD.md): design do jogo
- [GAME_RULES.md](documentation/GAME_RULES.md): regras e tabelas
- [COMBAT_SYSTEM.md](documentation/COMBAT_SYSTEM.md): motor de batalha
- [ARCHITECTURE.md](documentation/ARCHITECTURE.md): arquitetura e decisões
- [API.md](documentation/API.md): protocolo do servidor
- [DEPLOY.md](documentation/DEPLOY.md): implantação e atualização do servidor
- [CHECKLIST.md](documentation/CHECKLIST.md): o que está pronto, testado e pendente
