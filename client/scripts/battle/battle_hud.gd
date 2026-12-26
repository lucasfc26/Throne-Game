extends Control
## Painel do replay: lados, estruturas, narracao, linha do tempo e controles.
const Data := preload("res://scripts/battle/battle_data.gd")
const Bar := preload("res://scripts/battle/battle_bar.gd")
const Scrubber := preload("res://scripts/battle/battle_scrubber.gd")
const Stats := preload("res://scripts/battle/battle_stats.gd")
const KIND_NAMES := {"field": "Batalha campal", "siege": "Cerco", "interception": "Interceptação", "ambush": "Emboscada", "dungeon": "Masmorra", "rebellion": "Rebelião"}
const VIEWS := [["Visão geral", "eye"], ["Atacante", "sword_attack"], ["Defensor", "shield_defense"], ["Livre", "camera"]]

var viewer: Control
var data: Data
var _sides := {}
var _fort_bars: Array[Dictionary] = []
var _ticker: Label
var _ticker_old: Label
var _ticker_line := -2
var _title: Control
var _title_label: Label
var _title_sub: Label
var _moment: Label
var _scrub: Scrubber
var _play: Button
var _speed_buttons: Array[Button] = []
var _view_buttons: Array[Button] = []
var _stats: Stats
var _lines: Array[Dictionary] = []

func setup(v: Control) -> void:
	viewer = v
	data = v.data
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_read_timeline()
	_build_top()
	_build_title()
	_build_bottom()
	_stats = Stats.new()
	add_child(_stats)
	_stats.setup(data)
	_stats.visible = false

## Falas do mesmo quadro sao distribuidas ao longo dele.
func _read_timeline() -> void:
	var list: Array = data.rec.get("timeline", [])
	for i in list.size():
		var same := list.filter(func(e: Dictionary) -> bool: return int(e.t) == int(list[i].t))
		var k := same.find(list[i])
		_lines.append({"t": minf(float(list[i].t), data.n) + float(k) / same.size() - (1.5 if i == 0 else 0.0), "text": str(list[i].text)})

func _build_top() -> void:
	for id: String in ["a", "d"]:
		var right := id == "d"
		var p := UI.panel("dark")
		add_child(p)
		p.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT if right else Control.PRESET_TOP_LEFT)
		p.grow_horizontal = Control.GROW_DIRECTION_BEGIN if right else Control.GROW_DIRECTION_END
		p.offset_top = 4
		p.offset_left = -4 if right else 4
		p.offset_right = -4 if right else 4
		var box := UI.vbox(3)
		p.add_child(box)
		var head := UI.hbox(6)
		box.add_child(head)
		var color := data.side_color(id)
		var general := data.general(id)
		var leader := data.leader(id)
		var face: Control
		if general.is_empty():
			face = UI.emblem(Game.kingdom(leader.get("id")).get("emblem", "sword" if id == "a" else ("dragon" if data.dungeon else "tower")), color, 40)
		else:
			face = _portrait(int(general.get("portrait", 0)), color)
			UI.tip(face, "%s, nível %d (%s)" % [general.name, int(general.level), str(Game.info("traits", general.get("trait", "")).get("name", ""))])
		var info := UI.vbox(1)
		info.custom_minimum_size.x = 214
		var names: Array = data.side(id).get("kingdoms", [])
		var title := UI.label(str(leader.name) + (" e aliados" if names.size() > 1 else ""), "title")
		title.clip_text = true
		title.custom_minimum_size.x = 214
		var strategy: Dictionary = Game.info("attackStrategies" if id == "a" else "defenseStrategies", str(data.side(id).get("strategy", "")))
		var sub := UI.label("%s · %s" % [str(general.get("name", "Sem general")), str(strategy.get("name", ""))] if not data.dungeon or id == "a" else "Criaturas das profundezas", "small", UI.COLORS.text2)
		sub.clip_text = true
		var strength := Bar.new(color, Vector2(214, 11), right, 10)
		UI.tip(strength, "Efetivo: homens ainda de pé em relação ao início")
		var morale := Bar.new(UI.COLORS.gold, Vector2(214, 6), right)
		UI.tip(morale, "Moral")
		var row := UI.hbox(4)
		var total := UI.label("0", "body")
		var mood := UI.label("", "small", UI.COLORS.text2)
		for l: Control in [title, sub]:
			if right:
				(l as Label).horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			info.add_child(l)
		info.add_child(strength)
		info.add_child(morale)
		row.add_child(total if not right else mood)
		row.add_child(UI.spacer())
		row.add_child(mood if not right else total)
		info.add_child(row)
		head.add_child(info if right else face)
		head.add_child(face if right else info)
		var units := HFlowContainer.new()
		units.custom_minimum_size.x = 262
		units.add_theme_constant_override("h_separation", 7)
		units.add_theme_constant_override("v_separation", 1)
		units.alignment = FlowContainer.ALIGNMENT_END if right else FlowContainer.ALIGNMENT_BEGIN
		box.add_child(units)
		var cells := {}
		for g in data.groups.size():
			if data.groups[g].side != id:
				continue
			var unit: String = data.groups[g].unit
			if cells.has(unit):
				cells[unit].groups.append(g)
				continue
			var cell := UI.hbox(1)
			cell.add_child(unit_icon(unit))
			var count := UI.label("0", "body")
			cell.add_child(count)
			UI.tip(cell, data.unit_name(unit))
			units.add_child(cell)
			cells[unit] = {"groups": [g], "label": count, "cell": cell, "last": -1}
		_sides[id] = {"strength": strength, "morale": morale, "total": total, "mood": mood, "cells": cells, "last": -1}
	var mid := UI.vbox(2)
	add_child(mid)
	mid.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	mid.grow_horizontal = Control.GROW_DIRECTION_BOTH
	mid.offset_top = 3
	mid.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var ribbon := UI.ribbon(str(data.rec.get("territoryName", "")))
	ribbon.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	mid.add_child(ribbon)
	var weather := "" if data.dungeon else " · " + str(Game.info("weathers", str(data.rec.get("weather", "clear"))).get("name", ""))
	var chip := _chip(UI.label("%s · Rodada %d%s" % [KIND_NAMES.get(str(data.rec.get("kind", "field")), "Batalha"), int(data.rec.get("round", 0)), weather], "small", UI.COLORS.ivory))
	mid.add_child(chip)
	if data.has_fort:
		var bars := UI.vbox(2)
		for def: Array in [["wall", "Muralha", data.wall, "wallMax", UI.COLORS.stone], ["gate", "Portão", data.gate, "gateMax", Color("#A8743F")], ["castle", "Castelo", data.castle, "castleMax", Color("#8E7CC3")]]:
			if float(data.fort.get(def[3], 0)) <= 0.0:
				continue
			var line := UI.hbox(5)
			var name_label := UI.label(def[1], "small", UI.COLORS.ivory)
			name_label.custom_minimum_size.x = 44
			line.add_child(name_label)
			var bar := Bar.new(def[4], Vector2(110, 7), false, 5)
			bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			line.add_child(bar)
			bars.add_child(line)
			_fort_bars.append({"bar": bar, "series": def[2], "max": float(data.fort[def[3]])})
		if bars.get_child_count() == 0:
			bars.free()
		else:
			mid.add_child(_chip(bars))

func _chip(content: Control) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _shade(6, 2))
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(content)
	return p

static func _shade(h: int, v: int, alpha := 0.72) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.045, 0.06, 0.095, alpha)
	s.content_margin_left = h
	s.content_margin_right = h
	s.content_margin_top = v
	s.content_margin_bottom = v
	return s

func _portrait(index: int, color: Color) -> Control:
	var frame := PanelContainer.new()
	frame.add_theme_stylebox_override("panel", UI.flat(color.darkened(0.55), color, 2, 0))
	var t := TextureRect.new()
	t.texture = Art.portrait(index)
	t.custom_minimum_size = Vector2(48, 48)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_child(t)
	frame.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	return frame

## Icone da tropa; sem icone proprio, recorta o rosto do boneco parado.
static func unit_icon(unit: String, size := 16) -> TextureRect:
	if Art.has("icons", "unit_" + unit) or not Art.has("units", unit):
		return UI.icon("unit_" + unit if Art.has("icons", "unit_" + unit) else "army", size)
	var r := UI.icon("army", size)
	var e: Dictionary = Art.manifest.units[unit]
	var w := minf(float(e.w), 24.0)
	r.texture = Art.region(e.file, Rect2(float(e.foot[0]) - w * 0.5, maxf(0.0, float(e.foot[1]) - 26.0), w, w))
	return r

func _build_title() -> void:
	_title = VBoxContainer.new()
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_title)
	_title.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_title.offset_top = 150
	_title_label = UI.label("", "huge", UI.COLORS.title)
	_title_sub = UI.label("", "body", UI.COLORS.ivory)
	for l: Label in [_title_label, _title_sub]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.add_theme_color_override("font_outline_color", Color("#0B0F18"))
		l.add_theme_color_override("font_shadow_color", Color(0.03, 0.04, 0.07, 0.95))
		l.add_theme_constant_override("shadow_offset_x", 1)
		l.add_theme_constant_override("shadow_offset_y", 2)
		_title.add_child(l)
	_moment = UI.label("", "title", UI.COLORS.ivory)
	_moment.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_moment.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_moment.add_theme_stylebox_override("normal", _shade(10, 5, 0.8))
	add_child(_moment)
	_moment.set_anchors_and_offsets_preset(Control.PRESET_HCENTER_WIDE)
	_moment.anchor_top = 0.0
	_moment.anchor_bottom = 0.0
	_moment.anchor_left = 0.0
	_moment.anchor_right = 1.0
	_moment.offset_top = 162
	_moment.offset_bottom = 190
	_moment.visible = false

func _build_bottom() -> void:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UI.style("panel_dark", _shade(8, 4, 0.9), [8, 5, 8, 6]))
	add_child(p)
	p.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	p.grow_vertical = Control.GROW_DIRECTION_BEGIN
	p.offset_left = 0
	p.offset_right = 0
	var box := UI.vbox(3)
	p.add_child(box)
	_scrub = Scrubber.new()
	_scrub.setup(data, viewer.t_start(), viewer.t_end())
	_scrub.seek_to.connect(func(time: float) -> void: viewer.seek(time))
	box.add_child(_scrub)
	var row := UI.hbox(4)
	box.add_child(row)
	row.add_child(UI.icon_button("restart", "Recomeçar (R)", func() -> void: viewer.restart()))
	_play = UI.icon_button("pause", "Pausar ou continuar (Espaço)", func() -> void: viewer.toggle())
	row.add_child(_play)
	for i in viewer.SPEEDS.size():
		var s: float = viewer.SPEEDS[i]
		var b := UI.button("%sx" % (str(s).replace(".", ",") if s < 1.0 else str(int(s))), func() -> void: viewer.speed = s)
		b.toggle_mode = true
		b.custom_minimum_size.x = 30
		UI.tip(b, "Velocidade (tecla %d)" % (i + 1))
		row.add_child(b)
		_speed_buttons.append(b)
	row.add_child(UI.spacer())
	for i in VIEWS.size():
		var b := UI.button(VIEWS[i][0], func() -> void: viewer.set_view(i), VIEWS[i][1])
		b.toggle_mode = true
		if i == 3:
			UI.tip(b, "Arraste o campo, use as setas e a roda do mouse para aproximar")
		row.add_child(b)
		_view_buttons.append(b)
	row.add_child(UI.spacer())
	row.add_child(UI.button("Estatísticas", toggle_stats, "scroll"))
	row.add_child(UI.button("Resultado", func() -> void: viewer.skip(), "skip"))
	row.add_child(UI.icon_button("cross", "Fechar (Esc)", func() -> void: viewer.close()))
	for b in row.get_children():
		if b is Button:
			(b as Button).focus_mode = Control.FOCUS_NONE
	var strip := PanelContainer.new()
	strip.add_theme_stylebox_override("panel", _shade(12, 3, 0.66))
	strip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(strip)
	strip.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	strip.grow_vertical = Control.GROW_DIRECTION_BEGIN
	strip.offset_bottom = -72
	strip.offset_top = -72
	var lines := UI.vbox(0)
	strip.add_child(lines)
	_ticker_old = UI.label("", "small", UI.COLORS.text2)
	_ticker = UI.label("", "body", UI.COLORS.ivory)
	for l: Label in [_ticker_old, _ticker]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lines.add_child(l)

func stats_open() -> bool:
	return _stats != null and _stats.visible

func toggle_stats() -> void:
	_stats.visible = not _stats.visible
	if _stats.visible:
		_stats.refresh(viewer.t)

func on_seek() -> void:
	refresh(viewer.t)

func refresh(t: float) -> void:
	for id: String in _sides:
		var s: Dictionary = _sides[id]
		var now := data.side_men(id, t)
		var start := maxf(1.0, data.start_men[id])
		(s.strength as Bar).show_value(now / start, data.side_men(id, t - 1.6) / start)
		var m := data.series(data.morale[id], t)
		(s.morale as Bar).show_value(m / 100.0)
		(s.morale as Bar).color = UI.COLORS.gold if m > 35.0 else Color("#D0563F")
		(s.mood as Label).text = "Moral %d" % roundi(m)
		if now != s.last:
			s.last = now
			(s.total as Label).text = "Sem defensores" if data.groups.all(func(g: Dictionary) -> bool: return g.side != id) else "%s de %s homens" % [_num(now), _num(int(start))] if not (data.dungeon and id == "d") else "%s de %s criaturas" % [_num(now), _num(int(start))]
		for unit in s.cells:
			var c: Dictionary = s.cells[unit]
			var count := 0
			for g: int in c.groups:
				count += data.men_at(g, t)
			if count != c.last:
				c.last = count
				(c.label as Label).text = _num(count)
				(c.cell as Control).modulate = Color.WHITE if count > 0 else Color(1, 1, 1, 0.38)
	for f in _fort_bars:
		(f.bar as Bar).show_value(data.series(f.series, t) / f.max, data.series(f.series, t - 1.4) / f.max)
	_refresh_title(t)
	_refresh_ticker(t)
	_scrub.show_time(t)
	var icon := Art.icon("pause" if viewer.playing else "play")
	if _play.icon != icon:
		_play.icon = icon
	for i in _speed_buttons.size():
		_speed_buttons[i].set_pressed_no_signal(is_equal_approx(viewer.speed, viewer.SPEEDS[i]))
	for i in _view_buttons.size():
		_view_buttons[i].set_pressed_no_signal(viewer.view == i)
	if _stats.visible:
		_stats.refresh(t)

static func _num(v: int) -> String:
	var s := str(v)
	var out := ""
	while s.length() > 3:
		out = "." + s.right(3) + out
		s = s.left(s.length() - 3)
	return s + out

func _refresh_title(t: float) -> void:
	var shown := 0.0
	for c: Dictionary in data.chapters:
		var from: float = float(c.from) if int(c.from) > 0 else viewer.t_start()
		var ago := t - from
		if ago >= 0.0 and ago < 1.7 and c.stage != "result":
			shown = smoothstep(0.0, 0.2, ago) * (1.0 - smoothstep(1.3, 1.7, ago))
			_title_label.text = str(Data.STAGE_NAMES.get(c.stage, ""))
			_title_sub.text = str(data.rec.get("territoryName", "")) if int(c.from) == 0 else ""
	var moment := {}
	for m: Dictionary in viewer.world.choreo.moments:
		if t >= m.t and t < m.t + 1.25:
			moment = m
	_moment.visible = not moment.is_empty()
	if _moment.visible:
		_moment.text = moment.text
		var k: float = t - moment.t
		_moment.modulate.a = smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(1.0, 1.25, k))
		_moment.add_theme_color_override("font_color", data.side_color(moment.side).lightened(0.45) if moment.side in ["a", "d"] else UI.COLORS.ivory)
		shown = 0.0
	_title.visible = shown > 0.0
	_title.modulate.a = shown

func _refresh_ticker(t: float) -> void:
	var at := -1
	for i in _lines.size():
		if t >= _lines[i].t:
			at = i
	if at != _ticker_line:
		_ticker_line = at
		_ticker.text = _lines[at].text if at >= 0 else ""
		_ticker_old.text = _lines[at - 1].text if at > 0 else ""
	if at >= 0:
		_ticker.modulate.a = clampf((t - _lines[at].t) * 4.0, 0.25, 1.0)
