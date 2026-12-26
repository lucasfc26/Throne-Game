extends Control
## Desfecho em pergaminho: apenas o que BattleRecord.result informa.
const Data := preload("res://scripts/battle/battle_data.gd")
const Hud := preload("res://scripts/battle/battle_hud.gd")
const FATE := {"ok": "sem ferimentos", "wounded": "em recuperação", "killed": "tombou em combate", "captured": "em cativeiro"}
var data: Data
var viewer: Control

func setup(v: Control) -> void:
	viewer = v
	data = v.data
	mouse_filter = Control.MOUSE_FILTER_STOP
	var veil := ColorRect.new()
	veil.color = Color(0.03, 0.04, 0.07, 0.58)
	veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(veil)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(center)
	var page := UI.panel("parchment")
	page.custom_minimum_size = Vector2(640, 0)
	center.add_child(page)
	var box := UI.vbox(6)
	page.add_child(UI.margin(box, 8, 4, 8, 4))
	var res := data.result()
	var win := data.winner()
	var head := UI.vbox(1)
	box.add_child(head)
	var leader := data.leader(win)
	var title := UI.label("Vitória: %s" % str(leader.name), "title", UI.COLORS.ink_red)
	title.theme_type_variation = "HugeLabel" if str(leader.name).length() < 16 else "TitleLabel"
	title.add_theme_color_override("font_color", UI.COLORS.ink_red)
	var why := UI.label(_sentence(str(res.get("reason", ""))) + " " + str(data.rec.get("territoryName", "")) + ", rodada %d." % int(data.rec.get("round", 0)), "body", UI.COLORS.ink)
	for l: Label in [title, why]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		head.add_child(l)
	var tables := UI.hbox(18)
	tables.alignment = BoxContainer.ALIGNMENT_CENTER
	for side in ["a", "d"]:
		tables.add_child(_table(side, win == side))
	var scroll := UI.scroll(tables)
	scroll.custom_minimum_size.y = clampf(34.0 + 18.0 * _tallest(), 90.0, 196.0)
	box.add_child(scroll)
	var facts := _facts(res)
	if facts.get_child_count() > 0:
		box.add_child(HSeparator.new())
		box.add_child(facts)
	else:
		facts.free()
	var row := UI.hbox(10)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_child(UI.button("Assistir novamente", func() -> void: viewer.restart(), "restart"))
	row.add_child(UI.button("Fechar", func() -> void: viewer.close(), "check", "primary"))
	box.add_child(row)
	page.pivot_offset = Vector2(320, 180)
	page.modulate.a = 0.0
	var tw := create_tween().set_parallel()
	tw.tween_property(page, "modulate:a", 1.0, 0.25)
	tw.tween_property(veil, "color:a", 0.58, 0.3).from(0.0)
	Sfx.play("page")

static func _sentence(text: String) -> String:
	return text if text == "" or text.ends_with(".") else text + "."

## Soma por tipo de tropa: o mesmo tipo pode estar em varios postos e em reinos aliados.
func _merge(side: String) -> Dictionary:
	var out := {}
	var groups: Dictionary = data.result().get("groups", {})
	for g in data.groups:
		if g.side != side:
			continue
		var r: Dictionary = groups.get(g.id, {})
		var key := str(g.unit)
		var e: Dictionary = out.get_or_add(key, {"unit": g.unit, "color": g.color, "start": 0, "dead": 0, "wounded": 0, "survived": 0})
		for k in ["start", "dead", "wounded", "survived"]:
			e[k] += int(r.get(k, 0))
	return out

func _tallest() -> int:
	return maxi(_merge("a").size(), _merge("d").size()) + 1

func _table(side: String, won: bool) -> Control:
	var box := UI.vbox(3)
	var names: Array = data.side(side).get("kingdoms", []).map(func(k: Dictionary) -> String: return str(k.name))
	var head := UI.hbox(4)
	head.add_child(UI.icon("trophy" if won else "skull"))
	var l := UI.label(", ".join(names), "body", UI.COLORS.ink)
	l.theme_type_variation = "BoldLabel"
	l.clip_text = true
	l.custom_minimum_size.x = 230
	head.add_child(l)
	box.add_child(head)
	var grid := GridContainer.new()
	grid.columns = 6
	grid.add_theme_constant_override("h_separation", 9)
	grid.add_theme_constant_override("v_separation", 1)
	box.add_child(grid)
	for h in ["", "Tropa", "Início", "Mortos", "Feridos", "Vivos"]:
		grid.add_child(UI.label(h, "small", UI.COLORS.ink2))
	var sum := {"start": 0, "dead": 0, "wounded": 0, "survived": 0}
	var rows := _merge(side)
	for key in rows:
		var e: Dictionary = rows[key]
		grid.add_child(Hud.unit_icon(e.unit))
		grid.add_child(UI.label(data.unit_name(e.unit), "body", UI.COLORS.ink))
		_cells(grid, e)
		for k in sum:
			sum[k] += e[k]
	grid.add_child(Control.new())
	var total := UI.label("Total", "body", UI.COLORS.ink)
	total.theme_type_variation = "BoldLabel"
	grid.add_child(total)
	_cells(grid, sum)
	return box

func _cells(grid: GridContainer, e: Dictionary) -> void:
	for k in ["start", "dead", "wounded", "survived"]:
		var l := UI.label(Hud._num(int(e[k])), "body", {"start": UI.COLORS.ink, "dead": UI.COLORS.ink_red, "wounded": UI.COLORS.ink_gold, "survived": UI.COLORS.ink_green}[k])
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		grid.add_child(l)

func _fact(box: Control, icon_id: String, text: String) -> void:
	var row := UI.hbox(5)
	row.add_child(UI.icon(icon_id))
	row.add_child(UI.paragraph(text, "body", UI.COLORS.ink, 270))
	box.add_child(row)

func _facts(res: Dictionary) -> HBoxContainer:
	var both := UI.hbox(18)
	var left := UI.vbox(3)
	var right := UI.vbox(3)
	for g: Dictionary in res.get("generals", []):
		_fact(left, "general", "%s: %s, +%d de experiência (nível %d)." % [str(g.name), str(FATE.get(str(g.fate), "")), int(g.xpGained), int(g.level)])
	if bool(res.get("territoryCaptured", false)):
		_fact(right, "flag", "Território conquistado: %s." % str(data.rec.get("territoryName", "")))
	if res.get("kingdomFallen") != null:
		var fallen := str(Game.kingdom(res.kingdomFallen).get("name", data.leader("d").name))
		_fact(right, "crown", "%s caiu." % fallen)
	if int(res.get("castleDamage", 0)) > 0:
		_fact(right, "castle" if Art.has("icons", "castle") else "home", "Dano ao castelo: %s." % Hud._num(int(res.castleDamage)))
	var ruined: Array = res.get("destroyed", [])
	if not ruined.is_empty():
		_fact(right, "hammer", "Construções destruídas: %s." % ", ".join(ruined.map(func(b: Variant) -> String: return str(Game.info("buildings", str(b)).name))))
	var loot := {}
	for r in res.get("loot", {}):
		if int(res.loot[r]) > 0:
			loot[r] = int(res.loot[r])
	if not loot.is_empty():
		var row := UI.hbox(5)
		row.add_child(UI.icon("loot"))
		row.add_child(UI.label("Saque:", "body", UI.COLORS.ink))
		var cost := UI.cost_row(loot)
		row.add_child(cost)
		right.add_child(row)
	for b: VBoxContainer in [left, right]:
		if b.get_child_count() > 0:
			both.add_child(b)
		else:
			b.free()
	return both
