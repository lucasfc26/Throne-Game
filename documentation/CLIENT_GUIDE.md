# Guia do cliente (Godot 4.8, GDScript tipado)

Binário: `.tools/godot/Godot_v4.8-stable_win64_console.exe`. Base 960x540 (2x em 1080p), filtro nearest, renderer Compatibility.

## Regras
- O cliente só apresenta. Custos, bloqueios (`available`/`reason`), previsões e estimativas chegam prontos em `Game.view`. Nada de fórmula econômica ou militar aqui.
- Tipos exatos do que chega: `shared/src/view.ts`, `battle.ts`, `protocol.ts`; o que se envia: `orders.ts`. Números JSON chegam como float: converta com `int()`. Chaves opcionais podem faltar; campos podem ser `null`.
- Todo botão faz algo real. Erros do servidor aparecem com `UI.toast(res.message, "bad")`.
- Textos em português com acentuação correta. Sem emojis. Ícones sempre de `Art.icon(id)`.
- Cenas `.tscn` pequenas com script na raiz; o conteúdo repetitivo é montado por código com `UI.*`.
- Teclado: Esc fecha o painel superior. Alvos de clique >= 20 px na base 960x540.

## Autoloads
`Settings` (preferências, `--profile=`, `server_url()`; `--server=` só pelo editor e no executável de teste), `Net` (`await Net.request(tipo, dados)` -> `{ok,data,code,message}`), `Game` (estado + sinais + `submit_order`, `diplomacy`), `Art` (sprites, ícones, retratos), `Sfx` (áudio), `UI` (componentes).

### `UI` (autoload/ui_kit.gd)
```gdscript
UI.theme: Theme                                             # aplicado na raiz de cada tela
UI.COLORS["gold"]
UI.label(text, kind := "body", color := UI.COLORS.ivory) -> Label      # kind: small | body | title | huge
UI.rich(bbcode) -> RichTextLabel
UI.button(text, on_press := Callable(), icon_id := "", kind := "normal") -> Button   # kind: normal | primary | danger | flat
UI.icon_button(icon_id, tooltip, on_press := Callable()) -> Button
UI.panel(kind := "stone") -> PanelContainer                 # wood | parchment | stone | dark
UI.icon(id, size := 16) -> TextureRect
UI.cost_row(cost: Dictionary, available := {}) -> HBoxContainer        # vermelho no que falta
UI.bar(value, max_value, color := UI.COLORS.green, size := Vector2(80, 8)) -> ProgressBar
UI.scroll(content: Control) -> ScrollContainer
UI.clear(node: Node)                                        # remove filhos
UI.toast(text, tone := "info")                              # good | bad | info | war | diplomacy
UI.confirm(title, text, on_yes: Callable, danger := false)
UI.modal(title, content: Control) -> Control                # fecha com Esc / X; UI.close_modal()
UI.go(scene_path: String)                                   # troca de cena com fade
```
### `Sfx`
`Sfx.play(id)`: click, hover, open, close, build, coins, recruit, step, march, horse, sword, shield, arrow, bow, catapult, wall_hit, gate_break, explosion, horn, drum, crowd_cheer, crowd_panic, error, notify, chat, turn_start, magic, dragon, death, page, treaty, betrayal, thunder.
`Sfx.music(mood)`: menu, kingdom, diplomacy, war, victory, defeat. `Sfx.tension(0..1)`: camada de tambores sobre a música de gestão. `Sfx.ambience(id)`: kingdom, forest, wind, rain, battle, "".

## Cenas e donos
- `scenes/main_menu/`, `scenes/lobby/`, `scenes/interface/` (configurações, créditos, chat): shell.
- `scenes/world_map/world_map.tscn` (tela principal da partida: mapa + HUD + painéis), `scenes/kingdom/`: jogo. O shell troca para ela em `game_started`/reconexão; ela mesma chama `game.join` se `Game.view` estiver vazio.
- `scenes/battle/battle_viewer.tscn`: `func play(record: Dictionary) -> void`, `signal closed`. É um `Control` de tela cheia que o jogo sobrepõe ao mapa.
- `scenes/interface/chat_panel.tscn`: `Control` reutilizável (canais global, privado, aliança; `lobby` quando sem partida).

## Verificar visualmente
```bash
G=.tools/godot/Godot_v4.8-stable_win64_console.exe
$G --headless --path client --import                         # após criar PNG/WAV novos
$G --path client --position -4000,-4000 --resolution 1920x1080 res://tests/<cena>.tscn    # roda fora da tela visível
```
A cena de teste espera alguns quadros, grava `get_viewport().get_texture().get_image().save_png(...)` em `.tools/preview/` e chama `get_tree().quit()`. Sempre use um limite de tempo (`timeout 60`). Várias pessoas usam o mesmo projeto ao mesmo tempo: não apague `.godot/`.
Fixtures reais do motor em `client/data/fixtures/`: `view.json`, `map.json`, `report.json`, `battle_siege.json`, `battle_field.json`, `battle_dungeon.json` e `client/data/catalog.json`.
