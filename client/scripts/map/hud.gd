extends Control
## Molduras fixas da partida: recursos e relogio no topo, trilho de paineis a esquerda, ordens e confirmacao na base.
const Kit := preload("res://scripts/panels/kit.gd")
const Minimap := preload("res://scripts/map/minimap.gd")
const RAIL := [["kingdom", "Reino", "kingdom"], ["economy", "Economia", "economy"], ["buildings", "Construções", "construction"], ["army", "Exército", "military"], ["diplomacy", "Diplomacia", "diplomacy"], ["tech", "Tecnologia", "technology"], ["explore", "Exploração", "exploration"], ["spy", "Espionagem", "espionage"]]
const TOP_H := 32.0
const RAIL_W := 70.0
const BOTTOM_H := 34.0

var screen: Node
var minimap := Minimap.new()
var _resources := {}
var _round: Label
var _weather: TextureRect
var _timer: Label
var _timer_icon: TextureRect
var _timer_box: HBoxContainer
var _phase: Label
var _rail_buttons := {}
var _badges := {}
var _ticker: Label
var _ticker_icon: TextureRect
var _ticker_i := 0
var _ticker_t := 0.0
var _orders: Button
var _confirm: Button
var _players: HBoxContainer
var _chat: Button
var _bell: Button
var _net: TextureRect
var _hint: PanelContainer
var _hint_text: Label
var _tip: PanelContainer
var _tip_box: VBoxContainer
var _last_beep := -1
var _confirming := false

func build(owner_screen: Node) -> void:
	screen = owner_screen
	theme = UI.theme
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_build_rail()
	_build_top()
	_build_bottom()
	minimap.map_view = screen.map_view
	add_child(minimap)
	minimap.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	minimap.grow_vertical = Control.GROW_DIRECTION_BEGIN
	minimap.offset_left = RAIL_W + 4
	minimap.offset_bottom = -BOTTOM_H - 4
	_hint = UI.panel("dark")
	_hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hint_text = Kit.bold("", UI.COLORS.title)
	var row: HBoxContainer = UI.hbox(8)
	row.add_child(_hint_text)
	row.add_child(Kit.button("Cancelar", func() -> void: screen.hint_cancelled()))
	_hint.add_child(row)
	_hint.visible = false
	add_child(_hint)
	_hint.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_hint.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_hint.offset_top = TOP_H + 8
	_tip = PanelContainer.new()
	_tip.add_theme_stylebox_override("panel", UI.theme.get_stylebox("panel", "TooltipPanel"))
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.visible = false
	_tip.z_index = 50
	_tip_box = UI.vbox(1)
	_tip.add_child(_tip_box)
	add_child(_tip)

func _bar(id: String, pad: Array) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UI.style(id, UI.flat(Color("#2E2320"), Color("#6B4E33"), 1, 0), pad))
	p.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(p)
	return p

func _build_top() -> void:
	var p := _bar("hud_top", [6, 3, 6, 5])
	p.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	p.custom_minimum_size.y = TOP_H
	var row: HBoxContainer = UI.hbox(0)
	p.add_child(row)
	for id in Kit.RES:
		var b := Button.new()
		UI.wire(b)
		b.theme_type_variation = "FlatButton"
		b.custom_minimum_size = Vector2(88, 22)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.focus_mode = Control.FOCUS_NONE
		b.pressed.connect(func() -> void: screen.open_panel("economy", {"resource": id}))
		var h: HBoxContainer = UI.hbox(3)
		h.set_anchors_preset(Control.PRESET_FULL_RECT)
		h.offset_left = 3
		h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_child(Kit.icon(id))
		var stock := Kit.bold("0")
		h.add_child(stock)
		var delta := Kit.text("")
		h.add_child(delta)
		for c in h.get_children():
			(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(h)
		row.add_child(b)
		_resources[id] = [b, stock, delta]
	row.add_child(VSeparator.new())
	var info: HBoxContainer = UI.hbox(5)
	row.add_child(info)
	_round = Kit.bold("Rodada 1", UI.COLORS.title)
	_round.mouse_filter = Control.MOUSE_FILTER_PASS
	info.add_child(_round)
	_weather = Kit.icon("sun")
	info.add_child(_weather)
	_timer_box = UI.hbox(2)
	_timer_icon = Kit.icon("clock")
	_timer = Kit.bold("0:00")
	_timer.custom_minimum_size.x = 26
	_timer_box.add_child(_timer_icon)
	_timer_box.add_child(_timer)
	_timer_box.mouse_filter = Control.MOUSE_FILTER_PASS
	info.add_child(_timer_box)
	var menu: Button = UI.icon_button("settings", "Menu (Esc)", func() -> void: screen.toggle_panel("menu"))
	menu.focus_mode = Control.FOCUS_NONE
	info.add_child(menu)

func _build_rail() -> void:
	var p := _bar("hud_side", [4, 5, 6, 4])
	p.set_anchors_and_offsets_preset(Control.PRESET_LEFT_WIDE)
	p.offset_top = TOP_H - 2
	p.offset_bottom = -BOTTOM_H + 2
	p.custom_minimum_size.x = RAIL_W
	var v: VBoxContainer = UI.vbox(3)
	p.add_child(v)
	for r in RAIL:
		var b := Button.new()
		UI.wire(b)
		b.theme_type_variation = "FlatButton"
		b.custom_minimum_size = Vector2(60, 40)
		b.size_flags_vertical = Control.SIZE_EXPAND_FILL
		b.focus_mode = Control.FOCUS_NONE
		var box: VBoxContainer = UI.vbox(1)
		box.set_anchors_preset(Control.PRESET_FULL_RECT)
		box.alignment = BoxContainer.ALIGNMENT_CENTER
		box.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var pic := Kit.icon(r[2])
		pic.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(pic)
		var l := Kit.text(r[1])
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(l)
		b.add_child(box)
		b.pressed.connect(func() -> void: screen.toggle_panel(r[0]))
		v.add_child(b)
		_rail_buttons[r[0]] = [b, l]
		_badges[r[0]] = _badge(b, Vector2(-14, 2))

func _badge(host: Control, offset: Vector2) -> Label:
	var b := Kit.bold("", Color.WHITE)
	var style: StyleBoxFlat = UI.flat(UI.COLORS.red, Color("#1A1420"), 1, 2)
	style.content_margin_left = 3
	style.content_margin_right = 3
	b.add_theme_stylebox_override("normal", style)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	host.add_child(b)
	b.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	b.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	b.offset_right = offset.x + 10
	b.offset_top = offset.y
	b.visible = false
	return b

func _set_badge(l: Label, n: int) -> void:
	l.visible = n > 0
	l.text = str(n)
	l.reset_size()

func _build_bottom() -> void:
	var p := _bar("hud_bottom", [6, 5, 6, 4])
	p.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	p.grow_vertical = Control.GROW_DIRECTION_BEGIN
	p.custom_minimum_size.y = BOTTOM_H
	var row: HBoxContainer = UI.hbox(6)
	p.add_child(row)
	_net = Kit.icon("wifi")
	row.add_child(_net)
	_bell = UI.icon_button("bell", "Acontecimentos e notícias", func() -> void: screen.toggle_panel("events"))
	row.add_child(_bell)
	_badges["events"] = _badge(_bell, Vector2(-6, -4))
	var ticker: HBoxContainer = UI.hbox(4)
	ticker.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_ticker_icon = Kit.icon("scroll")
	ticker.add_child(_ticker_icon)
	_ticker = Kit.clipped("")
	ticker.add_child(_ticker)
	row.add_child(ticker)
	_players = UI.hbox(3)
	row.add_child(_players)
	_chat = UI.icon_button("chat", "Conversa", func() -> void: screen.toggle_chat())
	row.add_child(_chat)
	_badges["chat"] = _badge(_chat, Vector2(-6, -4))
	_orders = Kit.button("Ordens (0)", func() -> void: screen.toggle_panel("orders"), "scroll")
	row.add_child(_orders)
	_confirm = Kit.button("Confirmar rodada", _toggle_confirm, "check", "primary")
	_confirm.custom_minimum_size.x = 138
	UI.tip(_confirm, "A rodada avança quando todos confirmam ou o tempo acaba. Atalho: Espaço.")
	row.add_child(_confirm)
	for b: Button in [_bell, _chat, _orders, _confirm]:
		b.focus_mode = Control.FOCUS_NONE

func _toggle_confirm() -> void:
	if _confirming or Game.view.is_empty():
		return
	_confirming = true
	var want := not bool(Game.view.confirmed)
	var res: Dictionary = await screen.confirm(want)
	_confirming = false
	if res.ok:
		Game.view["confirmed"] = want
		Sfx.play("horn" if want else "page")
		refresh()
	else:
		UI.toast(res.message, "bad")

func confirm_turn() -> void:
	if not _confirm.disabled:
		_toggle_confirm()

func set_active(id: String) -> void:
	for k in _rail_buttons:
		var on: bool = k == id
		var b: Button = _rail_buttons[k][0]
		if on:
			b.add_theme_stylebox_override("normal", UI.theme.get_stylebox("pressed", "FlatButton"))
		else:
			b.remove_theme_stylebox_override("normal")
		(_rail_buttons[k][1] as Label).add_theme_color_override("font_color", UI.COLORS.title if on else UI.COLORS.ivory)

func set_unread(n: int) -> void:
	_set_badge(_badges.chat, n)

func refresh() -> void:
	if Game.view.is_empty():
		return
	var me := Game.me()
	for id in Kit.RES:
		var b: Button = _resources[id][0]
		var f := float(me.forecast[id])
		(_resources[id][1] as Label).text = Kit.short(me.available[id])
		(_resources[id][2] as Label).text = Kit.signed(f) if absf(f) < 1000 else ("+" if f > 0 else "") + Kit.short(f)
		(_resources[id][2] as Label).add_theme_color_override("font_color", Kit.tone_color(f))
		var starving := float(me.available[id]) + f < 0.0
		(_resources[id][1] as Label).add_theme_color_override("font_color", UI.COLORS.bad_text if starving else UI.COLORS.ivory)
		var lines: Array[String] = ["%s: %s disponível de %s" % [Kit.name_of("resources", id), Kit.grouped(me.available[id]), Kit.grouped(me.resources[id])]]
		if float(me.storage[id]) > 0 and float(me.storage[id]) < 9.0e8:
			lines.append("Depósito: %s" % Kit.grouped(me.storage[id]))
		lines.append("Próxima rodada: %s" % Kit.signed(f))
		for e in me.breakdown:
			if e.resource == id:
				lines.append("  %s  %s" % [Kit.signed(e.amount), e.label])
		if starving:
			lines.append("Atenção: vai faltar na próxima rodada.")
		b.tooltip_text = "\n".join(lines)
	var limit := int(Game.view.config.get("rounds", 0))
	_round.text = "Rodada %d%s" % [int(Game.view.round), "/%d" % limit if limit > 0 else ""]
	_round.tooltip_text = "Vence quem cumprir um dos objetivos" + (" ou tiver mais pontos na rodada %d." % limit if limit > 0 else ". Sem limite de rodadas.")
	var w := str(Game.view.weather)
	_weather.texture = Art.icon(Kit.ic({"clear": "sun", "rain": "rain", "storm": "storm", "fog": "fog_weather", "snow": "snow_weather"}.get(w, "sun")))
	UI.tip(_weather, Kit.name_of("weathers", w) + {"clear": ": marcha normal.", "rain": ": arcos e marchas sofrem.", "storm": ": marchas lentas e tiros imprecisos.", "fog": ": visão curta, emboscadas fáceis.", "snow": ": marcha penosa e atrito."}.get(w, ""))
	var orders: Array = Game.view.orders
	_orders.text = "Ordens (%d)" % orders.size()
	var phase := str(Game.phase.get("phase", Game.view.phase))
	_confirm.disabled = phase in ["resolving", "finished"]
	_confirm.text = {"resolving": "Resolvendo...", "finished": "Partida encerrada"}.get(phase, "Confirmado" if Game.view.confirmed else ("Encerrar diplomacia" if phase == "diplomacy" else "Confirmar rodada"))
	_confirm.theme_type_variation = "" if Game.view.confirmed else "PrimaryButton"
	var incoming: Array = Game.view.proposals.filter(func(p: Dictionary) -> bool: return p.to == me.id)
	_set_badge(_badges.diplomacy, incoming.size())
	_set_badge(_badges.events, (Game.view.events as Array).size())
	refresh_players()
	minimap.rebuild()

func refresh_players() -> void:
	UI.clear(_players)
	var confirmed: Array = Game.phase.get("confirmed", [])
	var online: Array = Game.phase.get("online", [])
	for k: Dictionary in Game.view.get("kingdoms", []) + ([Game.me()] if not Game.view.get("kingdoms", []).any(func(x: Dictionary) -> bool: return x.id == Game.me().id) else []):
		if not k.get("alive", true):
			continue
		var mine: bool = k.id == Game.me().id
		var holder := Control.new()
		holder.custom_minimum_size = Vector2(22, 22)
		holder.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		var e := Kit.emblem(k, 20)
		e.mouse_filter = Control.MOUSE_FILTER_IGNORE
		holder.add_child(e)
		var done: bool = confirmed.has(k.id) or (mine and Game.view.confirmed) or k.get("isBot", false)
		var here: bool = online.has(k.id) or mine or k.get("isBot", false)
		if done:
			var c := Kit.icon("check", 12)
			c.position = Vector2(11, 10)
			c.size = Vector2(12, 12)
			c.mouse_filter = Control.MOUSE_FILTER_IGNORE
			holder.add_child(c)
		if not here:
			e.modulate = Color(0.45, 0.45, 0.5)
		var known: bool = mine or k.get("met", true)
		UI.tip(holder, "%s: %s%s" % [k.name if known else "Reino desconhecido", "já confirmou" if done else "ainda planeja", "" if here else ", desconectado"])
		_players.add_child(holder)

func _process(delta: float) -> void:
	if Game.view.is_empty():
		return
	var s := Game.seconds_left()
	_timer_box.visible = true
	if s < 0:
		_timer.text = "livre"
		_timer_box.tooltip_text = "Sem limite de tempo: a rodada avança quando todos confirmam."
	else:
		_timer.text = "%d:%02d" % [s / 60, s % 60]
		_timer_box.tooltip_text = "Tempo restante nesta fase"
	var urgent := s >= 0 and s <= 10 and str(Game.phase.get("phase", "")) in ["planning", "diplomacy"]
	_timer.add_theme_color_override("font_color", (UI.COLORS.bad_text if int(Time.get_ticks_msec() / 250.0) % 2 == 0 else Color.WHITE) if urgent else UI.COLORS.ivory)
	if urgent and s != _last_beep and not Game.view.confirmed:
		_last_beep = s
		Sfx.play("drum" if s > 3 else "horn")
	_net.texture = Art.icon("wifi")
	_net.modulate = Color.WHITE if Net.is_ready else Color(1.0, 0.4, 0.35)
	_net.tooltip_text = "Conectado, resposta em %d ms" % Net.latency_ms if Net.is_ready else "Sem conexão: tentando voltar"
	_ticker_t -= delta
	if _ticker_t <= 0.0:
		_ticker_t = 5.0
		_next_news()
	if _tip.visible:
		_place_tip()

func reset_ticker() -> void:
	_ticker_i = 0
	_ticker_t = 0.0

func _next_news() -> void:
	var list: Array = screen.news
	if list.is_empty():
		_ticker.text = "Dê suas ordens, majestade."
		_ticker_icon.texture = Art.icon("scroll")
		return
	var n: Dictionary = list[_ticker_i % list.size()]
	_ticker_i += 1
	_ticker.text = str(n.text)
	_ticker.tooltip_text = str(n.text)
	_ticker.add_theme_color_override("font_color", {"good": UI.COLORS.good_text, "bad": UI.COLORS.bad_text, "war": UI.COLORS.bad_text, "diplomacy": UI.COLORS.gold}.get(n.tone, UI.COLORS.ivory))
	_ticker_icon.texture = Art.icon(Kit.ic(str(n.icon), "info"))
	_ticker.modulate.a = 0.0
	create_tween().tween_property(_ticker, "modulate:a", 1.0, 0.3)

func show_hint(text: String) -> void:
	_hint_text.text = text
	_hint.visible = text != ""
	_hint.reset_size()

# --- dica do mapa ----------------------------------------------------------------------------------
func map_tip(id: int, army_id: String) -> void:
	UI.clear(_tip_box)
	_tip.visible = false
	var t := Game.territory(id)
	if army_id != "":
		for a: Dictionary in Game.view.armies:
			if a.id == army_id:
				_tip_box.add_child(Kit.bold(str(a.name), Game.color_of(a.color).lightened(0.4)))
				_tip_box.add_child(Kit.text("%s: %s" % [Game.kingdom(a.ownerId).get("name", Game.me().name if a.mine else "Sem bandeira"), Kit.grouped(a.size) + " soldados" if a.units != null else str(a.sizeHint)]))
				if a.path is Array and not (a.path as Array).is_empty():
					_tip_box.add_child(Kit.muted("Rumo a %s, %s" % [Game.territory(int(a.path[-1])).get("name", "?"), Kit.rounds(a.eta if a.eta != null else 1)]))
	elif not t.is_empty():
		if t.vis == "unknown":
			_tip_box.add_child(Kit.muted("Terra desconhecida"))
		else:
			var k: Dictionary = Game.kingdom(t.ownerId) if t.ownerId != null else {}
			_tip_box.add_child(Kit.bold(str(t.name), Game.color_of(k.color).lightened(0.4) if not k.is_empty() else UI.COLORS.title))
			_tip_box.add_child(Kit.text("%s, %s" % [Kit.name_of("biomes", t.biome), str(k.name) if not k.is_empty() else "sem dono"]))
			var g := "Guarnição: " + (Kit.grouped(Kit.count(t.garrison)) if t.garrison != null else (str(t.garrisonHint) if str(t.garrisonHint) != "" else "?"))
			_tip_box.add_child(Kit.muted(g))
			if t.vis == "explored" and t.asOf != null:
				_tip_box.add_child(Kit.text("Informação da rodada %d" % int(t.asOf), UI.COLORS.gold))
	if _tip_box.get_child_count() == 0:
		return
	_tip.visible = true
	_tip.reset_size()
	_place_tip()

func _place_tip() -> void:
	var m := get_local_mouse_position()
	var p := m + Vector2(14, 16)
	if p.x + _tip.size.x > size.x - 4:
		p.x = m.x - _tip.size.x - 8
	if p.y + _tip.size.y > size.y - BOTTOM_H - 4:
		p.y = m.y - _tip.size.y - 8
	_tip.position = p.round()

func hide_tip() -> void:
	_tip.visible = false
