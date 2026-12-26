extends Control
## Tela inicial: cenario animado, logotipo e as portas de entrada do jogo.
const Session := preload("res://scripts/ui/session.gd")
const Backdrop := preload("res://scripts/ui/menu_backdrop.gd")
const LoginPanel := preload("res://scenes/main_menu/login_panel.gd")
const W := preload("res://scripts/ui/widgets.gd")
const Form := preload("res://scripts/ui/match_config_form.gd")
const MENU_WIDTH := 214.0
## Centro da coluna de menu e do logotipo
const AXIS := 222.0

var _column: VBoxContainer
var _profile: PanelContainer
var _continue: Button
var _logo: Control
var _busy := false
var _games: Array = []

func _ready() -> void:
	theme = UI.theme
	add_child(Backdrop.new())
	_build_logo()
	_column = UI.vbox(3)
	_column.custom_minimum_size.x = MENU_WIDTH
	_column.position = Vector2(AXIS - MENU_WIDTH / 2.0, 204)
	add_child(_column)
	_continue = _entry("Continuar", _on_continue, "crown", "primary")
	_continue.visible = false
	_entry("Jogar", _on_play, "war", "primary", "Partida rápida contra a máquina.")
	_entry("Multiplayer", _on_browser, "flag", "normal", "Veja as salas abertas.")
	_entry("Criar partida", _on_create, "kingdom", "normal", "Escolha as regras e convide amigos.")
	_entry("Entrar em partida", _on_join, "door", "normal", "Use o código do convite.")
	var gap := Control.new()
	gap.custom_minimum_size.y = 5
	_column.add_child(gap)
	var pair := UI.hbox(4)
	for d in [["Configurações", _on_settings], ["Créditos", _on_credits]]:
		var b := UI.button(d[0], d[1])
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pair.add_child(b)
	_column.add_child(pair)
	_entry("Sair", _on_quit).custom_minimum_size.y = 24
	var version := W.muted("Versão %s" % ProjectSettings.get_setting("application/config/version"))
	version.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 10)
	version.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	add_child(version)
	_profile = UI.panel("dark")
	_profile.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 12)
	_profile.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	add_child(_profile)
	Net.connected.connect(_on_session)
	Net.disconnected.connect(_draw_profile)
	Sfx.music("menu")
	Sfx.ambience("")
	_draw_profile()
	_entrance()
	if Net.is_ready:
		_on_session()
	elif OS.get_environment("MASEL_LAUNCH_TOKEN") != "":
		_enter_masel()
	elif Session.auto_resume and str(Settings.get_value("session_token")) != "":
		_resume()

func _entry(text: String, action: Callable, icon_id := "", kind := "normal", hint := "") -> Button:
	var b := UI.button(text, action, icon_id if Art.has("icons", icon_id) else "", kind)
	b.custom_minimum_size = Vector2(MENU_WIDTH, 30 if kind != "flat" else 24)
	if hint != "":
		b.tooltip_text = hint
	_column.add_child(b)
	return b

func _build_logo() -> void:
	if Art.has("ui", "logo"):
		var t := TextureRect.new()
		t.texture = Art.piece("ui", "logo")
		_logo = t
	else:
		var box := UI.vbox(0)
		box.add_child(UI.label("THRONE", "huge"))
		box.add_child(UI.label("Reinos em disputa"))
		_logo = box
	_logo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_logo)
	_logo.reset_size()
	_logo.position = Vector2(AXIS - _logo.size.x / 2.0, maxf(14.0, 186.0 - _logo.size.y)).round()

func _entrance() -> void:
	var home := _logo.position
	_logo.modulate.a = 0.0
	_logo.position = home - Vector2(0, 26)
	var tw := create_tween().set_parallel()
	tw.tween_property(_logo, "modulate:a", 1.0, 0.7)
	tw.tween_property(_logo, "position", home, 0.8).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	var i := 0
	for c: Control in _column.get_children():
		c.modulate.a = 0.0
		tw.tween_property(c, "modulate:a", 1.0, 0.3).set_delay(0.35 + i * 0.06)
		i += 1
	_column.position.x -= 24
	tw.tween_property(_column, "position:x", AXIS - MENU_WIDTH / 2.0, 0.7).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT).set_delay(0.3)

# --- sessao ---------------------------------------------------------------------------------------
func _draw_profile(connecting := false) -> void:
	UI.clear(_profile)
	var row := UI.hbox(8)
	_profile.add_child(row)
	var dot := ColorRect.new()
	dot.custom_minimum_size = Vector2(6, 6)
	dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	dot.color = UI.COLORS.gold if connecting else (UI.COLORS.green if Net.is_ready else UI.COLORS.red)
	row.add_child(dot)
	if connecting:
		row.add_child(UI.label("Conectando ao servidor..."))
	elif Net.is_ready:
		var who := UI.vbox(0)
		who.add_child(W.bold(str(Net.user.get("name", ""))))
		who.add_child(W.muted("Convidado" if Net.user.get("guest", false) else "Conta registrada"))
		row.add_child(who)
		row.add_child(UI.button("Trocar", func() -> void:
			UI.confirm("Sair desta conta?", "Convidados perdem o acesso às partidas ao sair." if Net.user.get("guest", false) else "Você poderá entrar de novo com seu nome e senha.", func() -> void:
				Session.logout()
				_continue.visible = false
				_games.clear()
				_draw_profile()
				_login(Callable()), Net.user.get("guest", false)), "", "flat"))
	else:
		row.add_child(UI.label("Fora do reino"))
		row.add_child(UI.button("Entrar", func() -> void: _login(Callable())))
	_profile.reset_size()

func _enter_masel() -> void:
	_draw_profile(true)
	var res: Dictionary = await Session.enter_masel()
	if not is_inside_tree():
		return
	_draw_profile()
	if not res.ok:
		UI.toast(res.message, "bad")

func _resume() -> void:
	_draw_profile(true)
	var res: Dictionary = await Session.resume()
	if not is_inside_tree():
		return
	_draw_profile()
	if not res.ok:
		UI.toast(res.message, "bad")

func _on_session() -> void:
	_draw_profile()
	var res: Dictionary = await Net.request("game.list")
	if not is_inside_tree():
		return
	_games = res.data.get("games", []) if res.ok else []
	var active := _games.filter(func(g: Dictionary) -> bool: return g.status == "active")
	_continue.visible = Session.in_room() or Game.game_id != "" or not _games.is_empty()
	_continue.text = "Voltar à sala" if Session.in_room() else ("Continuar" if Game.game_id != "" or not active.is_empty() else "Partidas anteriores")
	_continue.theme_type_variation = "PrimaryButton"

func _login(then: Callable) -> void:
	var p := LoginPanel.new()
	p.done.connect(func() -> void:
		UI.close_modal()
		if then.is_valid():
			then.call())
	UI.modal("Quem bate ao portão?", p)

## Executa 'action' ja conectado; pede identificacao antes, se preciso.
func _with_session(action: Callable) -> void:
	if _busy:
		return
	if Net.is_ready:
		action.call()
		return
	if OS.get_environment("MASEL_LAUNCH_TOKEN") != "":
		_busy = true
		_draw_profile(true)
		var platform: Dictionary = await Session.enter_masel()
		_busy = false
		if not is_inside_tree():
			return
		_draw_profile()
		if platform.ok:
			action.call()
			return
		UI.toast(platform.message, "bad")
		return
	if str(Settings.get_value("session_token")) != "":
		_busy = true
		_draw_profile(true)
		var res: Dictionary = await Session.resume()
		_busy = false
		if not is_inside_tree():
			return
		_draw_profile()
		if res.ok:
			action.call()
			return
		if res.code != "UNAUTHENTICATED":
			UI.toast(res.message, "bad")
	_login(action)

# --- entradas do menu -----------------------------------------------------------------------------
func _on_play() -> void:
	_with_session(_quick_match)

func _quick_match() -> void:
	if _busy:
		return
	_busy = true
	var config := Form.preset_config("quick")
	config.planningSeconds = 0 # so ha IA na mesa: a rodada anda quando voce confirmar
	var res: Dictionary = await Session.create_room("Campanha de %s" % str(Net.user.get("name", "Avalon")), "", config)
	if res.ok:
		for difficulty in ["easy", "normal", "normal"]:
			var added: Dictionary = await Net.request("lobby.addBot", {"difficulty": difficulty})
			if not added.ok:
				UI.toast(added.message, "bad")
				break
		UI.go(Session.ROOM)
	else:
		UI.toast(res.message, "bad")
	_busy = false

func _on_browser() -> void:
	_with_session(func() -> void: UI.go(Session.BROWSER))

func _on_create() -> void:
	_with_session(func() -> void: UI.go(Session.CREATE))

func _on_join() -> void:
	_with_session(_join_modal)

func _join_modal() -> void:
	var box := UI.vbox(9)
	box.custom_minimum_size.x = 270
	box.add_child(UI.paragraph("Peça ao anfitrião o código de seis letras da sala."))
	var code := W.field("CÓDIGO", "", 12)
	code.alignment = HORIZONTAL_ALIGNMENT_CENTER
	code.text_changed.connect(func(t: String) -> void:
		var caret := code.caret_column
		code.text = t.to_upper()
		code.caret_column = caret)
	box.add_child(code)
	var password := W.field("Senha, se houver", "", 40, true)
	box.add_child(password)
	var join := UI.button("Entrar na sala", Callable(), "", "primary")
	var go := func() -> void:
		if code.text.strip_edges() == "":
			UI.toast("Digite o código da sala.", "bad")
			return
		join.disabled = true
		var res: Dictionary = await Session.join_room(code.text, password.text)
		if res.ok:
			UI.go(Session.ROOM)
		else:
			UI.toast(res.message, "bad")
			if is_instance_valid(join):
				join.disabled = false
	join.pressed.connect(go)
	code.text_submitted.connect(func(_t: String) -> void: go.call())
	password.text_submitted.connect(func(_t: String) -> void: go.call())
	box.add_child(join)
	UI.modal("Entrar em partida", box)
	code.grab_focus.call_deferred()

func _on_continue() -> void:
	if Session.in_room():
		UI.go(Session.ROOM)
		return
	var active := _games.filter(func(g: Dictionary) -> bool: return g.status == "active")
	if _games.size() <= 1:
		var id: String = Game.game_id if Game.game_id != "" else str(_games[0].gameId)
		Session.open_game(id)
		return
	var list := UI.vbox(5)
	list.custom_minimum_size.x = 430
	for g in active + _games.filter(func(x: Dictionary) -> bool: return x.status != "active"):
		list.add_child(_game_row(g))
	UI.modal("Suas partidas", list)

func _game_row(g: Dictionary) -> Control:
	var p := UI.panel("dark")
	var row := UI.hbox(8)
	p.add_child(row)
	row.add_child(UI.emblem("crown", Game.color_of(g.color), 28))
	var texts := UI.vbox(0)
	texts.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	texts.add_child(W.bold("%s, em %s" % [g.kingdomName, g.name]))
	var others := UI.label("Rodada %d com %s" % [int(g.round), ", ".join(PackedStringArray(g.players))])
	others.theme_type_variation = "MutedLabel"
	others.clip_text = true
	texts.add_child(others)
	row.add_child(texts)
	var live: bool = g.status == "active"
	row.add_child(UI.button("Continuar" if live else "Ver desfecho", Session.open_game.bind(str(g.gameId)), "", "primary" if live else "normal"))
	return p

func _on_settings() -> void:
	UI.modal("Configurações", (load("res://scenes/interface/settings_panel.tscn") as PackedScene).instantiate())

func _on_credits() -> void:
	UI.modal("Créditos", (load("res://scenes/interface/credits_panel.tscn") as PackedScene).instantiate())

func _on_quit() -> void:
	UI.confirm("Deixar o trono?", "O reino aguardará o seu retorno.", func() -> void:
		Net.close()
		get_tree().quit())

func _unhandled_key_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		_on_quit()
