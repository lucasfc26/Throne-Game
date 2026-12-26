# THRONE

Estratégia medieval multiplayer em pixel art, para 2 a 8 jogadores. Todos planejam em segredo, a rodada se resolve no servidor e as batalhas são encenadas na tela.

## Jogar

**1. Servidor**, em um computador da rede. Precisa de [Node.js 22+](https://nodejs.org) e, para salvar as partidas, do Docker Desktop aberto.

Dê dois cliques em `iniciar-servidor.bat`, ou:

```powershell
npm run host
```

A janela mostra o endereço para os outros jogadores. Sem Docker o jogo funciona, mas as partidas somem ao fechar.

**2. Jogo**, em cada computador: abra `build/THRONE.exe`. O arquivo é único e pode ser copiado para outro PC sem instalar nada.

**3. Conectar.** No PC do servidor nada precisa mudar. Nos demais, abra Configurações e informe o endereço mostrado, por exemplo `http://192.168.0.10:8787`. Se não conectar, libere o Node.js no Firewall do Windows para redes privadas.

**4. Criar partida**, escolher uma predefinição e passar o código da sala aos amigos. Vagas podem ser preenchidas por IA. O botão **Jogar** abre uma partida rápida contra três IAs, sem relógio. Na primeira partida, o conselho ensina os comandos; depois ele fica em Menu, Lições do conselho.

Para dois clientes no mesmo PC, use perfis separados:

```powershell
.\build\THRONE.exe -- --profile=segundo
```

## Desenvolver

```powershell
npm install
```
```powershell
docker compose -f docker-compose.dev.yml up -d --wait
```
```powershell
npm run build
```

| Comando | O que faz |
|---|---|
| `npm run host` | servidor completo com banco |
| `npm test` | testes do motor e do servidor |
| `npm run test:e2e` | partida inteira com dois clientes Godot |
| `npm run export:game` | gera `build/THRONE.exe` |
| `npm run art`, `npm run audio` | redesenham sprites e sons |
| `npm run export:catalog`, `npm run export:rules` | atualizam o catálogo do cliente e as regras |

O cliente abre no Godot 4.8 pela pasta `client/`. Neste computador o editor está em `.tools/godot/`, fora do controle de versão.

## Documentação

- [GDD.md](documentation/GDD.md): design do jogo
- [GAME_RULES.md](documentation/GAME_RULES.md): regras e tabelas
- [COMBAT_SYSTEM.md](documentation/COMBAT_SYSTEM.md): motor de batalha
- [ARCHITECTURE.md](documentation/ARCHITECTURE.md): arquitetura e decisões
- [API.md](documentation/API.md): protocolo do servidor
- [DEPLOY.md](documentation/DEPLOY.md): implantação em VPS
- [CHECKLIST.md](documentation/CHECKLIST.md): o que está pronto, testado e pendente
