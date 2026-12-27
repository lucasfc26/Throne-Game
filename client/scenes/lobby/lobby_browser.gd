extends "res://scripts/ui/shell_screen.gd"
## Todas as salas do servidor, abertas ou em partida, com atualizacao automatica, entrada rapida e entrada por codigo.
const REFRESH := 4.0
var _list: VBoxContainer
var _status: Label
var _code: LineEdit
var _items: Array = []
var _loaded := false
var _joining := false

func _ready() -> void:
	build_frame("Salas", Vector2(800, 450))
	var refresh := UI.button("Atualizar", refresh_now)
	refresh.custom_minimum_size.x = 96
	refresh.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	header.add_child(refresh)
	var sheet := UI.panel("parchment")
	sheet.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(sheet)
	var inner := UI.vbox(4)
	sheet.add_child(inner)
	inner.add_child(_columns())
	_list = UI.vbox(3)
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var scroll := UI.scroll(UI.margin(_list, 0, 0, 5, 0))
	scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_RESERVE # as colunas ficam alinhadas com ou sem barra
	inner.add_child(scroll)
	_status = UI.label("Procurando salas...")
	_status.theme_type_variation = "MutedLabel"
	inner.add_child(_status)
	var foot := UI.hbox(7)
	foot.add_child(UI.label("Tem um convite?"))
	_code = W.field("CÓDIGO", "", 12)
	_code.size_flags_horizontal = Control.SIZE_FILL
	_code.custom_minimum_size.x = 110
	_code.text_submitted.connect(func(_t: String) -> void: _join_code())
	foot.add_child(_code)
	foot.add_child(UI.button("Entrar com código", _join_code))
	var gap := UI.spacer()
	gap.size_flags_vertical = Control.SIZE_FILL
	foot.add_child(gap)
	var quick := UI.button("Entrada rápida", _quick, "fast" if Art.has("icons", "fast") else "")
	quick.tooltip_text = "Entra na sala aberta mais cheia. Se não houver nenhuma, abre uma."
	foot.add_child(quick)
	var create := UI.button("Criar sala", func() -> void: UI.go(Session.CREATE), "kingdom" if Art.has("icons", "kingdom") else "", "primary")
	foot.add_child(create)
	body.add_child(foot)
	var timer := Timer.new()
	timer.wait_time = REFRESH
	timer.autostart = true
	timer.timeout.connect(refresh_now)
	add_child(timer)
	Net.connected.connect(refresh_now)
	refresh_now()

const WIDTHS := [0, 120, 134, 52, 116, 90]
func _columns() -> Control:
	var row := UI.hbox(8)
	var names := ["Sala", "Anfitrião", "Regras", "Reinos", "Situação", ""]
	for i in names.size():
		var l := W.muted(names[i])
		_size(l, i)
		row.add_child(l)
	return UI.margin(row, 8, 0, 20, 0)

func _size(c: Control, column: int) -> void:
	if WIDTHS[column] == 0:
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	else:
		c.custom_minimum_size.x = WIDTHS[column]

func refresh_now() -> void:
	if not Net.is_ready:
		_say("Sem conexão com o servidor. A lista volta assim que ele responder.", "MissingLabel")
		return
	var res: Dictionary = await Net.request("lobby.list")
	if not is_inside_tree():
		return
	if res.ok:
		show_items(res.data.get("lobbies", []))
	else:
		_say(res.message, "MissingLabel")

func _say(text: String, tone := "MutedLabel") -> void:
	_status.text = text
	_status.theme_type_variation = tone

func show_items(items: Array) -> void:
	var open := items.filter(func(it: Dictionary) -> bool: return it.status == "open").size()
	_say("A lista se atualiza sozinha." if items.is_empty() else "%d %s, %d em partida. A lista se atualiza sozinha." % [open, "sala aberta" if open == 1 else "salas abertas", items.size() - open])
	if _loaded and str(items) == str(_items):
		return
	_items = items
	_loaded = true
	UI.clear(_list)
	for it in items:
		_list.add_child(_row(it))
	if items.is_empty():
		var empty := UI.vbox(6)
		empty.alignment = BoxContainer.ALIGNMENT_CENTER
		empty.custom_minimum_size.y = 220
		var t := UI.label("Nenhum estandarte à vista", "title")
		t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		empty.add_child(t)
		var p := UI.label("Crie uma sala e envie o código aos seus rivais.")
		p.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		empty.add_child(p)
		_list.add_child(empty)

func _row(it: Dictionary) -> Control:
	var playing: bool = it.status == "in_game"
	var full: bool = int(it.players) >= int(it.maxPlayers)
	var p := PanelContainer.new()
	var box := UI.flat(Color("#C9B07E50"), Color("#8A623880"), 1, 1)
	box.set_content_margin_all(5)
	box.content_margin_left = 8
	p.add_theme_stylebox_override("panel", box)
	var row := UI.hbox(8)
	p.add_child(row)
	var title := UI.hbox(5)
	_size(title, 0)
	if it.hasPassword and Art.has("icons", "lock"):
		var lock := UI.icon("lock")
		lock.tooltip_text = "Pede senha"
		title.add_child(lock)
	var n := W.bold(str(it.name))
	n.clip_text = true
	n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_child(n)
	row.add_child(title)
	for pair in [[1, str(it.hostName)], [2, T.preset_name(str(it.preset))], [3, "%d de %d" % [int(it.players), int(it.maxPlayers)]], [4, "Em partida, rodada %d" % int(it.round) if playing else ("Completa" if full else "Aguardando")]]:
		var l := UI.label(pair[1])
		l.clip_text = true
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		_size(l, pair[0])
		row.add_child(l)
	var b := UI.button("Voltar" if it.mine else ("Fechada" if playing else ("Lotada" if full else "Entrar")), _join.bind(it), "", "primary")
	b.disabled = not it.mine and (playing or full)
	_size(b, 5)
	row.add_child(b)
	return p

func _join(it: Dictionary) -> void:
	if it.mine:
		if it.status == "in_game":
			Session.open_game(str(it.id))
		else:
			UI.go(Session.ROOM)
	elif it.hasPassword:
		_ask_password(str(it.code), str(it.name))
	else:
		_enter(str(it.code), "")

func _join_code() -> void:
	var code := _code.text.strip_edges().to_upper()
	if code == "":
		UI.toast("Digite o código da sala.", "bad")
		return
	for it in _items:
		if str(it.code) == code:
			_join(it)
			return
	_enter(code, "")

func _ask_password(code: String, title: String) -> void:
	var box := UI.vbox(9)
	box.custom_minimum_size.x = 260
	box.add_child(UI.paragraph("\"%s\" é uma sala fechada." % title))
	var f := W.field("Senha", "", 40, true)
	f.text_submitted.connect(func(t: String) -> void: _enter(code, t))
	box.add_child(f)
	box.add_child(UI.button("Entrar", func() -> void: _enter(code, f.text), "", "primary"))
	UI.modal("Senha da sala", box)
	f.grab_focus.call_deferred()

func _quick() -> void:
	_go_in(Session.quick_join)

func _enter(code: String, password: String) -> void:
	_go_in(Session.join_room.bind(code, password), code, password)

func _go_in(action: Callable, code := "", password := "") -> void:
	if _joining:
		return
	_joining = true
	var res: Dictionary = await action.call()
	_joining = false
	if res.ok:
		UI.go(Session.ROOM)
	elif res.code == "WRONG_PASSWORD" and password == "" and is_inside_tree():
		_ask_password(code, code)
	else:
		UI.toast(res.message, "bad")
		if is_inside_tree():
			refresh_now()
