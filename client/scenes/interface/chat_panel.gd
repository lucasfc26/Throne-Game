extends PanelContainer
## Conversa reutilizavel. Sem partida: canal da sala. Em partida: Global, Aliança e Privado.
## A tela do jogo so precisa instanciar e dar tamanho; 'unread_changed' alimenta o aviso no HUD.
signal unread_changed(total: int)

const NAMES := {"lobby": "Sala", "global": "Global", "alliance": "Aliança", "private": "Privado"}
var channel := "global"
var _tabs: HBoxContainer
var _tab_buttons := {}
var _log: RichTextLabel
var _entry: LineEdit
var _send_button: Button
var _target: OptionButton
var _unread := {}
var _channels: Array = []
var _sending := false
var _lines := 0

func _ready() -> void:
	theme_type_variation = "DarkPanel"
	if theme == null and not get_parent() is Control:
		theme = UI.theme
	custom_minimum_size = custom_minimum_size.max(Vector2(230, 120))
	var box := UI.vbox(4)
	add_child(box)
	_tabs = UI.hbox(2)
	box.add_child(_tabs)
	_log = RichTextLabel.new()
	_log.scroll_following = true
	_log.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_log.selection_enabled = true
	_log.context_menu_enabled = true
	box.add_child(_log)
	_target = OptionButton.new()
	_target.fit_to_longest_item = false
	_target.clip_text = true
	_target.tooltip_text = "Para quem vai a mensagem"
	box.add_child(_target)
	var row := UI.hbox(4)
	_entry = LineEdit.new()
	_entry.max_length = 300
	_entry.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_entry.keep_editing_on_text_submit = true
	_entry.text_submitted.connect(func(_t: String) -> void: send())
	row.add_child(_entry)
	_send_button = UI.button("Enviar", send)
	row.add_child(_send_button)
	box.add_child(row)
	Game.chat_received.connect(_on_message)
	Game.view_changed.connect(_on_view)
	Net.connected.connect(_load_history)
	visibility_changed.connect(_mark_read)
	_setup_channels()
	_load_history()

func unread_total() -> int:
	var n := 0
	for k in _unread:
		n += int(_unread[k])
	return n

func open_private(kingdom_id: String) -> void:
	select_channel("private")
	for i in _target.item_count:
		if str(_target.get_item_metadata(i)) == kingdom_id:
			_target.select(i)
	_entry.grab_focus()

func select_channel(id: String) -> void:
	channel = id
	_entry.placeholder_text = {"lobby": "Fale com a sala", "global": "Fale com todos os reinos", "alliance": "Fale com seus aliados", "private": "Mensagem reservada"}[id]
	_target.visible = id == "private"
	_mark_read()
	_redraw()

func _setup_channels() -> void:
	var wanted := ["lobby"] if Game.view.is_empty() and Game.game_id == "" else ["global", "alliance", "private"]
	if wanted == _channels:
		return
	_channels = wanted
	UI.clear(_tabs)
	_tab_buttons.clear()
	_unread.clear()
	for id: String in wanted:
		var b := UI.button(NAMES[id], select_channel.bind(id), "", "flat")
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_tabs.add_child(b)
		_tab_buttons[id] = b
	_tabs.visible = wanted.size() > 1
	_fill_targets()
	select_channel(wanted[0])

func _on_view() -> void:
	_setup_channels()
	_fill_targets()

func _fill_targets() -> void:
	var kept: Variant = _target.get_selected_metadata() if _target.selected >= 0 else null
	_target.clear()
	for k in Game.view.get("kingdoms", []):
		if k.get("relation") == "self" or not k.get("alive", true) or not k.get("met", true):
			continue
		_target.add_item(str(k.name))
		var i := _target.item_count - 1
		_target.set_item_metadata(i, str(k.id))
		if kept != null and str(k.id) == str(kept):
			_target.select(i)
	_target.disabled = _target.item_count == 0
	if _target.item_count == 0:
		_target.add_item("Nenhum reino encontrado ainda")

func _load_history() -> void:
	if not Net.is_ready:
		return
	var res: Dictionary = await Net.request("chat.history")
	if not is_inside_tree() or not res.ok:
		return
	var seen := {}
	var merged: Array[Dictionary] = []
	for m: Dictionary in res.data.get("messages", []) + Game.chat:
		if not seen.has(m.id):
			seen[m.id] = true
			merged.append(m)
	merged.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.at) < float(b.at))
	Game.chat = merged
	_redraw()

func _channel_of(m: Dictionary) -> String:
	var c := str(m.get("channel", ""))
	return _channels[0] if c == "system" else c

func _on_message(m: Dictionary) -> void:
	var c := _channel_of(m)
	if not c in _channels:
		return
	if c == channel:
		_append(m)
	var mine: bool = _is_mine(m)
	if not mine and m.get("channel") != "system":
		Sfx.play("chat")
	if not mine and (c != channel or not is_visible_in_tree()):
		_unread[c] = int(_unread.get(c, 0)) + 1
		_draw_tabs()

func _is_mine(m: Dictionary) -> bool:
	if m.get("fromId") == null:
		return false
	var id := str(m.fromId)
	return id == str(Net.user.get("id", "-")) or id == str(Game.me().get("id", "-"))

func _mark_read() -> void:
	if is_visible_in_tree() and _unread.get(channel, 0) != 0:
		_unread[channel] = 0
	_draw_tabs()

func _draw_tabs() -> void:
	for id: String in _tab_buttons:
		var b: Button = _tab_buttons[id]
		var n := int(_unread.get(id, 0))
		b.text = NAMES[id] if n == 0 else "%s (%d)" % [NAMES[id], n]
		b.add_theme_color_override("font_color", UI.COLORS.title if id == channel else (UI.COLORS.bad_text if n > 0 else UI.COLORS.text2))
		for state in ["normal", "hover", "pressed"]:
			b.add_theme_stylebox_override(state, UI.theme.get_stylebox("tab_selected" if id == channel else "tab_unselected", "TabBar"))
	unread_changed.emit(unread_total())

func _redraw() -> void:
	_log.clear()
	_lines = 0
	for m in Game.chat:
		if _channel_of(m) == channel:
			_append(m)
	if _lines == 0:
		_log.push_color(Color(UI.COLORS.text2, 0.8))
		_log.add_text({"lobby": "A sala está em silêncio. Quebre o gelo.", "global": "Nenhum arauto falou ainda.", "alliance": "Só seus aliados leem este canal.", "private": "Conversas a portas fechadas aparecem aqui."}[channel])
		_log.pop()

func _append(m: Dictionary) -> void:
	if _lines == 0:
		_log.clear() # remove o texto de canal vazio
	else:
		_log.newline()
	_lines += 1
	if m.get("channel") == "system":
		_log.push_color(UI.COLORS.gold)
		_log.add_text(str(m.text))
		_log.pop()
		return
	_log.push_bold()
	_log.push_color(Game.color_of(m.get("color")).lerp(Color.WHITE, 0.25))
	var who := str(m.get("fromName", ""))
	if channel == "private" and m.get("toId") != null and _is_mine(m):
		who = "Para %s" % str(Game.kingdom(m.toId).get("name", "reino"))
	_log.add_text(who + ": ")
	_log.pop()
	_log.pop()
	_log.add_text(str(m.text))

func send() -> void:
	var text := _entry.text.strip_edges()
	if text == "" or _sending:
		return
	var data := {"channel": channel, "text": text}
	if channel == "private":
		if _target.disabled:
			UI.toast("Encontre outro reino antes de enviar mensagens.", "bad")
			return
		data["to"] = str(_target.get_selected_metadata())
	_sending = true
	_entry.clear()
	var res: Dictionary = await Net.request("chat.send", data)
	_sending = false
	if not res.ok:
		UI.toast(res.message, "bad")
		if is_inside_tree() and _entry.text == "":
			_entry.text = text
