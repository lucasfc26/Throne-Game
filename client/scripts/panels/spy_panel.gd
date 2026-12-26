extends "res://scripts/panels/base.gd"
## Espionagem: alvo, missao, territorio opcional e o arquivo de relatorios.
const NEEDS_PLACE := ["sabotage", "scout_buildings"]
var target := ""
var mission := "scout_armies"
var place := -1

func _init() -> void:
	super()
	title = "Espionagem"
	icon_id = "espionage"
	wanted_width = 640

func opened() -> void:
	target = str(args.get("target", ""))
	place = int(args.get("territory", -1))
	if place >= 0:
		mission = "scout_buildings"

func header_extra(row: HBoxContainer) -> void:
	var used := Kit.pending({"type": "spy"}).size()
	row.add_child(Kit.chip("espionage", "%d/%d" % [used, int(Game.me().spy.capacity)], "Missões ordenadas nesta rodada e limite de espiões"))

func build() -> void:
	var targets: Array = Game.view.kingdoms.filter(func(k: Dictionary) -> bool: return k.id != Game.me().id and k.met and k.alive)
	var cols: HBoxContainer = UI.hbox(8)
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var left: VBoxContainer = UI.vbox(5)
	if targets.is_empty():
		left.add_child(Kit.para("Nenhum reino encontrado para espionar.", UI.COLORS.text2))
	else:
		_mission(left, targets)
	var ls := scroller("mission", left)
	ls.custom_minimum_size.x = 316
	cols.add_child(ls)
	var right: VBoxContainer = UI.vbox(5)
	right.add_child(Kit.section("Relatórios", "scroll"))
	var intel: Array = (Game.me().intel as Array).duplicate()
	intel.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.round) > int(b.round))
	if intel.is_empty():
		right.add_child(Kit.para("Nenhum relatório ainda.", UI.COLORS.text2))
	for r in intel:
		right.add_child(_report(r))
	cols.add_child(scroller("reports", right))
	body.add_child(cols)

func _mission(box: VBoxContainer, targets: Array) -> void:
	if not targets.any(func(k: Dictionary) -> bool: return k.id == target):
		target = str(targets[0].id)
	box.add_child(Kit.section("Alvo", "eye"))
	var row: HBoxContainer = UI.hbox(5)
	row.add_child(Kit.emblem(Game.kingdom(target), 24))
	row.add_child(Kit.option(targets.map(func(k: Dictionary) -> Array: return [k.id, k.name]), target, func(id: String) -> void:
		target = id
		place = -1
		refresh()))
	box.add_child(row)
	box.add_child(Kit.section("Missão", "espionage"))
	var chosen := {}
	for m: Dictionary in Game.me().spy.missions:
		if m.id == mission:
			chosen = m
		var info := Game.info("missions", m.id)
		var b := Button.new()
		UI.wire(b)
		b.theme_type_variation = "SlotButton"
		b.custom_minimum_size.y = 26
		if m.id == mission:
			b.add_theme_stylebox_override("normal", UI.theme.get_stylebox("pressed", "SlotButton"))
		b.pressed.connect(func() -> void:
			mission = m.id
			refresh())
		var h: HBoxContainer = UI.hbox(5)
		h.set_anchors_preset(Control.PRESET_FULL_RECT)
		h.offset_left = 5
		h.offset_right = -5
		h.add_child(Kit.icon("spy_" + str(m.id), 16, "", "espionage"))
		h.add_child(Kit.clipped(str(info.name), UI.COLORS.ivory if m.available else UI.COLORS.text2))
		h.add_child(UI.cost_row(m.cost, Game.me().available))
		for n in [h] + h.get_children():
			(n as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(h)
		UI.tip(b, str(info.get("desc", "")))
		box.add_child(b)
	box.add_child(Kit.para(str(Game.info("missions", mission).get("desc", "")), UI.COLORS.text2))
	if mission in NEEDS_PLACE:
		var options := [["-1", "Capital ou alvo à escolha do espião"]]
		for t in Game.view.territories:
			if t.ownerId == target and t.vis != "unknown":
				options.append([str(int(t.id)), str(t.name)])
		box.add_child(Kit.option(options, str(place), func(id: String) -> void: place = int(id)))
	var send: Button = Kit.button("Enviar espião", _send, "espionage", "primary")
	send.disabled = not chosen.get("available", false)
	box.add_child(send)
	if send.disabled:
		box.add_child(Kit.reason(str(chosen.get("reason", "Indisponível."))))

func _send() -> void:
	var o := {"type": "spy", "targetKingdomId": target, "mission": mission}
	if place >= 0 and mission in NEEDS_PLACE:
		o["territoryId"] = place
	await order(o, "door", "O espião parte ao cair da noite.")

func _report(r: Dictionary) -> Control:
	var made := Kit.card("parchment")
	var h: HBoxContainer = UI.hbox(5)
	h.add_child(Kit.icon("spy_" + str(r.mission), 16, "", "espionage"))
	var t := UI.paragraph(str(r.title), "body", UI.COLORS.ink_red) as Label
	t.theme_type_variation = "BoldLabel"
	h.add_child(t)
	made[1].add_child(h)
	made[1].add_child(UI.paragraph("Rodada %d, %s%s" % [int(r.round), Game.kingdom(r.targetId).get("name", "?"), "" if r.success else (". Espião capturado" if r.caught else ". Sem sucesso")], "body", UI.COLORS.ink2))
	for line in r.lines:
		made[1].add_child(UI.paragraph(str(line)))
	return made[0]
