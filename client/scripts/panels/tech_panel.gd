extends "res://scripts/panels/base.gd"
## Arvore de tecnologias em quatro ramos, com linhas de dependencia e estado por no.
const BRANCHES := [["economy", "Economia", "economy", "#D9A441"], ["military", "Militar", "sword", "#C85A4A"], ["defense", "Defesa", "shield", "#6F95B8"], ["knowledge", "Saber", "arcane", "#A690EE"]]
const NODE := Vector2(150, 38)
const LABEL_W := 70.0
var selected := ""

class Links extends Control:
	var lines: Array = []
	func _draw() -> void:
		for l in lines:
			var a: Vector2 = l[0]
			var b: Vector2 = l[1]
			var mid := roundf((a.x + b.x) * 0.5 + l[3])
			for pass_data in [[Color("#0F1522"), 4.0], [l[2], 2.0]]:
				draw_line(a, Vector2(mid, a.y), pass_data[0], pass_data[1])
				draw_line(Vector2(mid, a.y), Vector2(mid, b.y), pass_data[0], pass_data[1])
				draw_line(Vector2(mid, b.y), b, pass_data[0], pass_data[1])

func _init() -> void:
	super()
	title = "Tecnologia"
	icon_id = "technology"
	wanted_width = 880

func header_extra(row: HBoxContainer) -> void:
	var r: Variant = Game.me().get("researching")
	if r is Dictionary:
		row.add_child(Kit.chip("clock", "%s: %s" % [Kit.name_of("techs", r.tech), Kit.rounds(r.roundsLeft)], "Pesquisa em andamento", UI.COLORS.gold))
	row.add_child(Kit.chip("arcane", Kit.grouped(Game.me().available.arcane), "Conhecimento disponível"))

func _option(id: String) -> Dictionary:
	for o in Game.me().techOptions:
		if o.tech == id:
			return o
	return {}

func _state(id: String) -> String:
	var me := Game.me()
	if (me.techs as Array).has(id):
		return "done"
	if me.researching is Dictionary and me.researching.tech == id:
		return "active"
	if not Kit.pending({"type": "research", "tech": id}).is_empty():
		return "active"
	var o := _option(id)
	return "open" if o.get("available", false) else "locked"

func build() -> void:
	var canvas := Control.new()
	var links := Links.new()
	links.mouse_filter = Control.MOUSE_FILTER_IGNORE
	canvas.add_child(links)
	var positions := {}
	var y := 0.0
	var right := 0.0
	for branch in BRANCHES:
		var techs: Array = Game.catalog.get("techs", []).filter(func(t: Dictionary) -> bool: return t.branch == branch[0])
		var by_tier := {}
		for t in techs:
			var tier := int(t.tier)
			if branch[0] == "knowledge" and tier == 4:
				tier = 3
			by_tier[tier] = by_tier.get(tier, []) + [t]
		var tallest := 1
		for tier in by_tier:
			tallest = maxi(tallest, (by_tier[tier] as Array).size())
		var height := tallest * (NODE.y + 4)
		var band := ColorRect.new()
		band.color = Color(Color(branch[3]), 0.10)
		band.position = Vector2(0, y)
		band.mouse_filter = Control.MOUSE_FILTER_IGNORE
		band.set_meta("band", true)
		canvas.add_child(band)
		canvas.move_child(band, 0)
		band.size = Vector2(10, height)
		var head: VBoxContainer = UI.vbox(0)
		head.position = Vector2(4, y)
		head.size = Vector2(LABEL_W - 6, height)
		head.alignment = BoxContainer.ALIGNMENT_CENTER
		var ic := Kit.icon(branch[2], 16)
		ic.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		head.add_child(ic)
		var name_label := Kit.bold(branch[1], Color(branch[3]))
		name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		head.add_child(name_label)
		canvas.add_child(head)
		for tier in by_tier:
			var column: Array = by_tier[tier]
			for i in column.size():
				var p := Vector2(LABEL_W + 6 + (int(tier) - 1) * (NODE.x + 34), y + height * (i + 0.5) / column.size() - NODE.y * 0.5).round()
				positions[column[i].id] = p
				right = maxf(right, p.x + NODE.x)
				canvas.add_child(_node(column[i], p, Color(branch[3])))
		y += height + 5
	for t in Game.catalog.get("techs", []):
		var n := 0
		for r in t.requires:
			if positions.has(r) and positions.has(t.id):
				var done: bool = (Game.me().techs as Array).has(r)
				links.lines.append([positions[r] + Vector2(NODE.x, NODE.y * 0.5), positions[t.id] + Vector2(0, NODE.y * 0.5 + (n * 8 - 4 * ((t.requires as Array).size() - 1))), UI.COLORS.gold if done else Color("#56647A"), n * 4.0])
				n += 1
	links.size = Vector2(right, y)
	for c in canvas.get_children():
		if c.has_meta("band"):
			c.size.x = right + 6
	canvas.custom_minimum_size = Vector2(right + 6, y)
	var cols: HBoxContainer = UI.hbox(8)
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var s := scroller("tree", canvas)
	cols.add_child(s)
	cols.add_child(_details())
	body.add_child(cols)

func _node(t: Dictionary, p: Vector2, color: Color) -> Control:
	var state := _state(t.id)
	var b := Button.new()
	UI.wire(b)
	b.position = p
	b.size = NODE
	b.custom_minimum_size = NODE
	var bg: Color = {"done": color.darkened(0.55), "active": Color("#4A3A1C"), "open": Color("#26334A"), "locked": Color("#171E2B")}[state]
	var edge: Color = {"done": color, "active": UI.COLORS.gold, "open": Color("#8FA0B8"), "locked": Color("#38445A")}[state]
	for st in ["normal", "hover", "pressed", "focus"]:
		var box: StyleBoxFlat = UI.flat(bg.lightened(0.08) if st != "normal" else bg, UI.COLORS.title if selected == t.id or st == "hover" else edge, 2 if state != "locked" or selected == t.id else 1, 2)
		b.add_theme_stylebox_override(st, box)
	b.pressed.connect(func() -> void:
		selected = t.id
		refresh())
	var h: HBoxContainer = UI.hbox(5)
	h.set_anchors_preset(Control.PRESET_FULL_RECT)
	h.offset_left = 6
	h.offset_right = -4
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var pic := Kit.icon("tech_" + str(t.id), 16, "", {"economy": "gold", "military": "sword", "defense": "shield", "knowledge": "arcane"}.get(t.branch, "book"))
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(pic)
	var v: VBoxContainer = UI.vbox(0)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var n := Kit.clipped(str(t.name), UI.COLORS.ivory if state != "locked" else Color("#98A2B2"), true)
	n.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(n)
	var text := ""
	var tone: Color = UI.COLORS.text2
	match state:
		"done":
			text = "Dominada"
			tone = UI.COLORS.good_text
		"active":
			var r: Variant = Game.me().researching
			text = Kit.rounds(r.roundsLeft) if r is Dictionary and r.tech == t.id else "Ordem emitida"
			tone = UI.COLORS.gold
		"open":
			text = "Disponível"
			tone = UI.COLORS.ivory
		_:
			text = "Bloqueada"
	var l := Kit.clipped(text, tone)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(l)
	h.add_child(v)
	b.add_child(h)
	return b

func _details() -> Control:
	if selected == "":
		var r: Variant = Game.me().researching
		if r is Dictionary:
			selected = str(r.tech)
		else:
			for o in Game.me().techOptions:
				if o.available:
					selected = o.tech
					break
		if selected == "" and not (Game.catalog.get("techs", []) as Array).is_empty():
			selected = str(Game.catalog.techs[0].id)
	var t := Game.info("techs", selected)
	var state := _state(selected)
	var o := _option(selected)
	var p: PanelContainer = UI.panel("parchment")
	p.custom_minimum_size.x = 196
	var v: VBoxContainer = UI.vbox(5)
	p.add_child(v)
	var n: Label = UI.paragraph(str(t.name), "title", UI.COLORS.ink_red, 160)
	v.add_child(n)
	v.add_child(UI.paragraph(str(t.get("desc", "")), "body", UI.COLORS.ink, 160))
	v.add_child(UI.paragraph(str(t.get("effectText", "")), "body", UI.COLORS.ink_green, 160))
	if not (t.get("requires", []) as Array).is_empty():
		var needs: Array = (t.requires as Array).map(func(r: String) -> String: return Kit.name_of("techs", r))
		v.add_child(UI.paragraph("Exige: " + ", ".join(PackedStringArray(needs)), "body", UI.COLORS.ink2, 160))
	var opens: Array = Game.catalog.techs.filter(func(x: Dictionary) -> bool: return (x.requires as Array).has(selected)).map(func(x: Dictionary) -> String: return str(x.name))
	if not opens.is_empty():
		v.add_child(UI.paragraph("Abre caminho para: " + ", ".join(PackedStringArray(opens)), "body", UI.COLORS.ink2, 160))
	var figure := CenterContainer.new()
	figure.size_flags_vertical = Control.SIZE_EXPAND_FILL
	figure.add_child(Kit.building({"economy": "workshop", "military": "smithy", "defense": "walls", "knowledge": "magic_academy"}.get(t.get("branch"), "library"), 3, Vector2(96, 96), "idle0", Game.color_of(Game.me().color)))
	v.add_child(figure)
	if state == "done":
		v.add_child(Kit.chip("check", "Tecnologia dominada", "", UI.COLORS.ink_green))
	elif state == "active":
		v.add_child(Kit.chip("clock", "Estudiosos trabalhando", "", UI.COLORS.ink_gold))
	else:
		var cost: Dictionary = o.get("cost", t.get("cost", {}))
		var row: HBoxContainer = UI.cost_row(cost, Game.me().available)
		v.add_child(row)
		v.add_child(Kit.chip("clock", Kit.rounds(o.get("rounds", t.get("rounds", 1))), "Tempo de pesquisa", UI.COLORS.ink))
		var b: Button = Kit.button("Pesquisar", func() -> void: order({"type": "research", "tech": selected}, "page", "Pesquisa iniciada: %s." % t.name), "book", "primary")
		b.disabled = not o.get("available", false)
		if b.disabled:
			v.add_child(UI.paragraph(str(o.get("reason", "Indisponível.")), "body", UI.COLORS.ink_red, 160))
		v.add_child(b)
	return p
