extends PanelContainer
## Estatisticas ao vivo: curva de efetivo e perdas por tipo de tropa.
const Data := preload("res://scripts/battle/battle_data.gd")
var data: Data
var _chart: Control
var _rows: Array[Dictionary] = []
var _t := 0.0

func setup(d: Data) -> void:
	data = d
	theme_type_variation = "StonePanel"
	set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT)
	grow_horizontal = Control.GROW_DIRECTION_BEGIN
	grow_vertical = Control.GROW_DIRECTION_BOTH
	offset_right = -8
	offset_left = -8
	offset_top = 20
	offset_bottom = 20
	var box := UI.vbox(4)
	add_child(box)
	box.add_child(UI.label("Estatísticas", "title", UI.COLORS.title))
	box.add_child(UI.label("Homens de pé ao longo da batalha", "small", UI.COLORS.text2))
	_chart = Control.new()
	_chart.custom_minimum_size = Vector2(300, 74)
	_chart.draw.connect(_draw_chart)
	box.add_child(_chart)
	var grid := GridContainer.new()
	grid.columns = 5
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 1)
	for h in ["", "Tropa", "Início", "Agora", "Baixas"]:
		grid.add_child(UI.label(h, "small", UI.COLORS.text2))
	for side in ["a", "d"]:
		var seen := {}
		for g in data.groups.size():
			if data.groups[g].side == side:
				seen.get_or_add(data.groups[g].unit, []).append(g)
		for unit: String in seen:
			var icon: TextureRect = preload("res://scripts/battle/battle_hud.gd").unit_icon(unit)
			grid.add_child(icon)
			grid.add_child(UI.label(data.unit_name(unit), "small", data.side_color(side).lightened(0.45)))
			var cells: Array[Label] = []
			for k in 3:
				var l := UI.label("", "small", UI.COLORS.bad_text if k == 2 else UI.COLORS.ivory)
				l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
				grid.add_child(l)
				cells.append(l)
			_rows.append({"groups": seen[unit], "cells": cells})
	box.add_child(grid)

func refresh(t: float) -> void:
	_t = t
	_chart.queue_redraw()
	for r in _rows:
		var start := 0
		var now := 0
		for g: int in r.groups:
			start += data.men[0][g]
			now += data.men_at(g, t)
		r.cells[0].text = str(start)
		r.cells[1].text = str(now)
		r.cells[2].text = str(start - now)

func _draw_chart() -> void:
	var s := _chart.size
	_chart.draw_rect(Rect2(Vector2.ZERO, s), Color("#131A28"))
	var top := maxf(1.0, maxf(data.start_men.a, data.start_men.d))
	for k in range(1, 4):
		_chart.draw_rect(Rect2(0, roundf(s.y * k / 4.0), s.x, 1), Color(1, 1, 1, 0.06))
	for side: String in ["a", "d"]:
		var pts := PackedVector2Array()
		for b in data.n + 1:
			pts.append(Vector2(s.x * b / maxf(1.0, data.n), s.y - 2.0 - (s.y - 6.0) * data.side_men(side, b) / top))
		var color := data.side_color(side).lightened(0.15)
		_chart.draw_polyline(pts, Color("#0B0F18"), 4.0)
		_chart.draw_polyline(pts, color, 2.0)
	var x := roundf(s.x * clampf(_t / maxf(1.0, data.n), 0.0, 1.0))
	_chart.draw_rect(Rect2(x, 0, 1, s.y), Color("#F2D48C"))
