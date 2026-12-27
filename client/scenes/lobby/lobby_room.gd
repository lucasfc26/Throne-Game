extends "res://scripts/ui/shell_screen.gd"
## Sala de espera: reinos presentes, brasao do jogador, regras, convite, conversa e inicio.
const Form := preload("res://scripts/ui/match_config_form.gd")
const SWATCH := 26

var _members: VBoxContainer
var _rules: GridContainer
var _goals: Label
var _rules_button: Button
var _code: Label
var _name: LineEdit
var _colors: HBoxContainer
var _emblems: HBoxContainer
var _preview: CenterContainer
var _ready_button: Button
var _start: Button
var _hint: Label
var _leaving := false
var _member_ids: Array = []
var _row_height := 35

func _ready() -> void:
	build_frame(str(Game.lobby.get("name", "Sala")), Vector2(900, 512), "Sair da sala", 154)
	_build_invite()
	var columns := UI.hbox(8)
	columns.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(columns)
	var left := UI.vbox(6)
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	columns.add_child(left)
	_members = UI.vbox(3)
	left.add_child(UI.scroll(_members))
	left.add_child(_build_rules())
	var right := UI.vbox(6)
	right.custom_minimum_size.x = 316
	columns.add_child(right)
	right.add_child(_build_identity())
	var chat: Control = (load("res://scenes/interface/chat_panel.tscn") as PackedScene).instantiate()
	chat.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right.add_child(chat)
	body.add_child(_build_footer())
	Game.lobby_changed.connect(_refresh)
	Game.lobby_closed.connect(_on_closed)
	Game.game_started.connect(_on_started)
	Net.connected.connect(_on_reconnected)
	Sfx.music("menu")
	if Game.lobby.is_empty():
		UI.toast("Esta sala não existe mais.", "bad")
		UI.go.call_deferred(Session.BROWSER)
		return
	_refresh()

# --- montagem -------------------------------------------------------------------------------------
func _build_invite() -> void:
	var plate := PanelContainer.new()
	plate.theme_type_variation = "SlotPanel"
	plate.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var row := UI.hbox(6)
	plate.add_child(row)
	row.add_child(W.muted(" Convite"))
	_code = UI.label("", "title", UI.COLORS.title)
	row.add_child(_code)
	var copy := UI.icon_button("copy", "Copiar o código do convite", func() -> void:
		DisplayServer.clipboard_set(_code.text)
		UI.toast("Código %s copiado." % _code.text, "good"))
	if not Art.has("icons", "copy"):
		copy.icon = null
		copy.text = "Copiar"
	row.add_child(copy)
	header.add_child(plate)

func _build_rules() -> Control:
	var p := UI.panel("dark")
	var box := UI.vbox(3)
	p.add_child(box)
	var top := UI.hbox(6)
	var t := UI.label("Regras da partida")
	t.theme_type_variation = "GoldLabel"
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(t)
	_rules_button = UI.button("Mudar regras", _edit_rules)
	top.add_child(_rules_button)
	box.add_child(top)
	_rules = GridContainer.new()
	_rules.columns = 3
	_rules.add_theme_constant_override("h_separation", 12)
	_rules.add_theme_constant_override("v_separation", 1)
	box.add_child(_rules)
	_goals = UI.paragraph("")
	_goals.theme_type_variation = "MutedLabel"
	box.add_child(_goals)
	return p

func _build_identity() -> Control:
	var p := UI.panel("stone")
	var row := UI.hbox(10)
	p.add_child(row)
	_preview = CenterContainer.new()
	_preview.custom_minimum_size = Vector2(52, 52)
	row.add_child(_preview)
	var box := UI.vbox(5)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(box)
	_name = W.field("Nome do reino", "", 24)
	_name.tooltip_text = "Nome do seu reino"
	_name.text_submitted.connect(func(_t: String) -> void: _name.release_focus())
	_name.focus_exited.connect(func() -> void: _send_identity({}))
	box.add_child(_name)
	_colors = UI.hbox(2)
	box.add_child(_colors)
	_emblems = UI.hbox(2)
	box.add_child(_emblems)
	return p

func _build_footer() -> Control:
	var foot := UI.hbox(10)
	_hint = UI.paragraph("")
	_hint.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_hint.custom_minimum_size.y = 28
	foot.add_child(_hint)
	_ready_button = UI.button("", _toggle_ready)
	_ready_button.custom_minimum_size = Vector2(130, 30)
	_ready_button.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	foot.add_child(_ready_button)
	_start = UI.button("Começar a partida", _on_start, "war" if Art.has("icons", "war") else "", "primary")
	_start.custom_minimum_size = Vector2(170, 30)
	_start.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	foot.add_child(_start)
	return foot

# --- estado ---------------------------------------------------------------------------------------
func _refresh() -> void:
	if Game.lobby.is_empty() or _leaving:
		return
	var lobby := Game.lobby
	var me: Dictionary = Session.me_in_lobby()
	if me.is_empty():
		_leaving = true
		Game.lobby = {}
		UI.toast("Você não faz mais parte desta sala.", "bad")
		UI.go(Session.BROWSER)
		return
	var host: bool = Session.is_host()
	_code.text = str(lobby.code)
	var ids: Array = lobby.members.map(func(m: Dictionary) -> String: return str(m.id))
	if not _member_ids.is_empty() and ids.size() > _member_ids.size():
		Sfx.play("horn")
	_member_ids = ids
	_draw_members(lobby, me, host)
	_draw_rules(lobby.config, host)
	_draw_identity(lobby, me)
	_ready_button.text = "Cancelar pronto" if me.ready else "Estou pronto"
	_ready_button.theme_type_variation = "Button" if me.ready else "PrimaryButton"
	_ready_button.visible = not host
	_start.visible = host
	var why := _start_problem(lobby, me)
	_start.disabled = why != "" or lobby.status != "open"
	if lobby.status != "open":
		_say("Os reinos estão sendo formados...", "GoldLabel")
	elif host:
		_say(why if why != "" else "Todos a postos. O destino dos reinos está em suas mãos.", "MissingLabel" if why != "" else "BonusLabel")
	else:
		_say("Aguardando o anfitrião começar." if me.ready else "Confirme quando seu reino estiver preparado.", "MutedLabel")

func _say(text: String, tone: String) -> void:
	_hint.text = text
	_hint.theme_type_variation = tone

func _start_problem(lobby: Dictionary, me: Dictionary) -> String:
	if lobby.members.size() < 2:
		return "São necessários ao menos 2 reinos: convide alguém ou chame a máquina."
	var waiting := []
	for m in lobby.members:
		if m.isBot or m.id == me.id:
			continue
		if not m.ready:
			waiting.append(str(m.name) + ("" if m.online else " (fora do ar)"))
	return "" if waiting.is_empty() else "Falta confirmar: %s." % ", ".join(PackedStringArray(waiting))

func _draw_members(lobby: Dictionary, me: Dictionary, host: bool) -> void:
	UI.clear(_members)
	# poucas vagas: linhas mais altas e brasoes maiores
	_row_height = clampi(int(292.0 / int(lobby.config.maxPlayers)) - 3, 35, 58)
	for m in lobby.members:
		_members.add_child(_member_row(m, m.id == me.id, host))
	for i in range(lobby.members.size(), int(lobby.config.maxPlayers)):
		_members.add_child(_empty_row(host and i == lobby.members.size()))

func _row_box(bg: Color, edge: Color) -> PanelContainer:
	var p := PanelContainer.new()
	var s := UI.flat(bg, edge, 1, 1)
	s.content_margin_left = 6; s.content_margin_right = 6; s.content_margin_top = 2; s.content_margin_bottom = 2
	p.add_theme_stylebox_override("panel", s)
	p.custom_minimum_size.y = _row_height
	return p

func _member_row(m: Dictionary, mine: bool, host: bool) -> Control:
	var color: Color = Game.color_of(m.color)
	var p := _row_box(Color("#151C2BD0").lerp(color, 0.13), Color(UI.COLORS.gold, 0.8) if mine else Color(color, 0.45))
	var row := UI.hbox(8)
	p.add_child(row)
	row.add_child(UI.emblem(m.emblem, color, 48 if _row_height >= 54 else 28))
	var texts := UI.vbox(-2)
	texts.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	texts.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var kingdom := W.bold(str(m.kingdomName))
	kingdom.clip_text = true
	kingdom.add_theme_color_override("font_color", color.lerp(Color("#FFF6DC"), 0.45))
	texts.add_child(kingdom)
	var who := W.muted("Máquina, nível %s" % str(T.BOTS.get(m.get("difficulty", "normal"), "normal")).to_lower() if m.isBot else str(m.name) + (" (você)" if mine else ""))
	who.clip_text = true
	texts.add_child(who)
	row.add_child(texts)
	if m.isHost:
		row.add_child(_tag("Anfitrião", UI.COLORS.gold))
	if not m.isBot:
		if not m.online:
			row.add_child(_tag("Fora do ar", UI.COLORS.bad_text))
		elif not m.isHost:
			row.add_child(_tag("Pronto" if m.ready else "Preparando", UI.COLORS.good_text if m.ready else UI.COLORS.text2))
	else:
		row.add_child(_tag("Pronto", UI.COLORS.good_text))
	if host and not mine:
		var kick := UI.close_button(_kick.bind(m))
		kick.tooltip_text = "Remover da sala"
		row.add_child(kick)
	return p

func _tag(text: String, color: Color) -> Control:
	var p := PanelContainer.new()
	var s := UI.flat(Color(color, 0.12), Color(color, 0.6), 1, 1)
	s.content_margin_left = 5; s.content_margin_right = 5; s.content_margin_top = 0; s.content_margin_bottom = 1
	p.add_theme_stylebox_override("panel", s)
	p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	p.add_child(UI.label(text, "small", color))
	return p

func _empty_row(with_controls: bool) -> Control:
	var p := _row_box(Color("#0F152280"), Color("#56647A60"))
	var row := UI.hbox(4)
	p.add_child(row)
	var t := W.muted("Trono vago")
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(t)
	if with_controls:
		row.add_child(UI.label("Chamar a máquina:"))
		for id: String in T.BOTS:
			var b := UI.button(T.BOTS[id], _add_bot.bind(id))
			b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			row.add_child(b)
	return p

func _draw_rules(config: Dictionary, host: bool) -> void:
	UI.clear(_rules)
	_rules_button.visible = host
	for s in T.summary(config):
		var l := UI.label("%s: %s" % [s[1], s[2]])
		l.clip_text = true
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.tooltip_text = l.text
		l.mouse_filter = Control.MOUSE_FILTER_PASS
		_rules.add_child(l)
	var goals := ", ".join(PackedStringArray(T.victories(config))).to_lower()
	_goals.text = "%s. Vitória: %s." % [T.preset_name(str(config.get("preset", "custom"))), goals if goals != "" else "maior prestígio ao fim das rodadas"]

func _draw_identity(lobby: Dictionary, me: Dictionary) -> void:
	if not _name.has_focus():
		_name.text = str(me.kingdomName)
	UI.clear(_preview)
	_preview.add_child(UI.emblem(me.emblem, Game.color_of(me.color), 48))
	var taken := {}
	for m in lobby.members:
		if m.id != me.id:
			taken[m.color] = str(m.kingdomName)
	UI.clear(_colors)
	for c in Game.catalog.get("colors", []):
		var b := Button.new()
		b.theme_type_variation = "SlotButton"
		b.custom_minimum_size = Vector2(SWATCH, 22)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.disabled = taken.has(c.id)
		b.tooltip_text = "%s (usada por %s)" % [c.name, taken[c.id]] if taken.has(c.id) else str(c.name)
		var fill := ColorRect.new()
		fill.color = Color(c.hex) if not taken.has(c.id) else Color(c.hex).darkened(0.65)
		fill.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 5)
		fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(fill)
		if c.id == me.color:
			b.add_theme_stylebox_override("normal", UI.theme.get_stylebox("pressed", "SlotButton"))
		UI.wire(b)
		b.pressed.connect(_send_identity.bind({"color": c.id}))
		_colors.add_child(b)
	UI.clear(_emblems)
	var badge := preload("res://scripts/ui/emblem_badge.gd")
	for e in Game.catalog.get("emblems", []):
		var b := UI.icon_button(badge.icon_id(str(e.id)), str(e.name), _send_identity.bind({"emblem": e.id}))
		b.custom_minimum_size = Vector2(SWATCH, 26)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.material = Art.team_material(Game.color_of(me.color))
		for state in ["normal", "hover", "pressed"]:
			var tight: StyleBox = UI.theme.get_stylebox("pressed" if state != "normal" or e.id == me.emblem else "normal", "SlotButton").duplicate()
			tight.set_content_margin_all(1)
			b.add_theme_stylebox_override(state, tight)
		_emblems.add_child(b)

# --- acoes ----------------------------------------------------------------------------------------
func _call(type: String, data := {}) -> bool:
	var res: Dictionary = await Net.request(type, data)
	if not res.ok:
		UI.toast(res.message, "bad")
	return res.ok

func _send_identity(change: Dictionary) -> void:
	var me: Dictionary = Session.me_in_lobby()
	if me.is_empty() or _leaving:
		return
	var n := _name.text.strip_edges()
	if n.length() < 2:
		n = str(me.kingdomName)
		_name.text = n
	var wanted := {"kingdomName": n, "color": change.get("color", me.color), "emblem": change.get("emblem", me.emblem)}
	if wanted.kingdomName == str(me.kingdomName) and wanted.color == me.color and wanted.emblem == me.emblem:
		return
	if not await _call("lobby.identity", wanted) and is_inside_tree():
		_refresh()

func _toggle_ready() -> void:
	await _call("lobby.ready", {"ready": not bool(Session.me_in_lobby().get("ready", false))})

func _add_bot(difficulty: String) -> void:
	await _call("lobby.addBot", {"difficulty": difficulty})

func _kick(m: Dictionary) -> void:
	if m.isBot:
		await _call("lobby.kick", {"memberId": m.id})
		return
	UI.confirm("Remover jogador?", "%s será retirado da sala." % m.name, func() -> void: _call("lobby.kick", {"memberId": m.id}), true)

func _on_start() -> void:
	_start.disabled = true
	_say("Convocando os reinos...", "GoldLabel")
	if not await _call("lobby.start") and is_inside_tree():
		_refresh()

func _edit_rules() -> void:
	var box := UI.vbox(7)
	box.custom_minimum_size = Vector2(770, 400)
	var form: HBoxContainer = Form.new()
	form.config = (Game.lobby.config as Dictionary).duplicate(true)
	form.min_players = maxi(2, Game.lobby.members.size())
	form.size_flags_vertical = Control.SIZE_EXPAND_FILL
	box.add_child(form)
	var apply := UI.button("Aplicar regras", func() -> void:
		if form.problem() != "":
			UI.toast(form.problem(), "bad")
			return
		if await _call("lobby.config", {"config": form.config}):
			UI.close_modal()
			UI.toast("Regras atualizadas.", "good"), "", "primary")
	apply.custom_minimum_size = Vector2(150, 28)
	apply.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	box.add_child(apply)
	UI.modal("Regras da partida", box)

func go_back() -> void:
	UI.confirm("Sair da sala?", "A sala passará a outro anfitrião ou será desfeita." if Session.is_host() else "Você pode voltar com o mesmo código.", func() -> void:
		_leaving = true
		await Session.leave_room()
		UI.go(Session.BROWSER))

func _on_closed(reason: String) -> void:
	if _leaving:
		return
	_leaving = true
	UI.toast(reason if reason != "" else "A sala foi desfeita.", "bad")
	UI.go(Session.BROWSER)

func _on_started(game_id: String) -> void:
	_leaving = true
	Game.lobby = {}
	Sfx.play("horn")
	Session.open_game(game_id)

func _on_reconnected() -> void:
	if Game.game_id != "":
		_on_started(Game.game_id)
	elif Game.lobby.is_empty():
		_on_closed("A sala foi desfeita enquanto você estava fora.")
	else:
		_refresh()
