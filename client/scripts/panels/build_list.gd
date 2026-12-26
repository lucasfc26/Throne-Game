extends RefCounted
## Construcoes de um territorio meu: o que existe (melhorar, reparar) e o que pode ser erguido, por categoria.
const Kit := preload("res://scripts/panels/kit.gd")

static func state_of(b: Dictionary) -> String:
	var ratio := float(b.hp) / maxf(1.0, float(b.get("maxHp", b.hp)))
	return "destroyed" if ratio <= 0.0 else ("damaged" if ratio < 0.55 else "idle0")

static func option_for(t: Dictionary, id: String) -> Dictionary:
	for o in t.own.buildOptions:
		if o.building == id:
			return o
	return {}

static func existing(panel: Node, t: Dictionary, wide := false) -> Control:
	var box: Container
	if wide:
		var g := GridContainer.new()
		g.columns = 2
		g.add_theme_constant_override("h_separation", 5)
		g.add_theme_constant_override("v_separation", 5)
		box = g
	else:
		box = UI.vbox(4)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if (t.buildings as Array).is_empty():
		return Kit.muted("Nenhuma construção de pé.")
	for b: Dictionary in t.buildings:
		box.add_child(row(panel, t, b))
	return box

static func row(panel: Node, t: Dictionary, b: Dictionary) -> Control:
	var id := str(b.type)
	var info := Game.info("buildings", id)
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(6)
	made[1].add_child(h)
	h.add_child(Kit.building(id, int(b.level), Vector2(44, 40), state_of(b), Game.color_of(Game.me().get("color")), str(info.get("desc", ""))))
	var v: VBoxContainer = UI.vbox(2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(v)
	var top: HBoxContainer = UI.hbox(4)
	var names: Variant = info.get("levelNames")
	var shown := str(info.name)
	if names is Array and int(b.level) >= 1 and int(b.level) <= (names as Array).size():
		shown = str(names[int(b.level) - 1])
	top.add_child(Kit.clipped(shown, UI.COLORS.ivory, true))
	top.add_child(Kit.pips(int(b.level), int(info.get("maxLevel", 3))))
	v.add_child(top)
	var working := int(b.get("roundsLeft", 0)) > 0
	if working:
		v.add_child(Kit.chip("build", "Nível %d em %s" % [int(b.get("targetLevel", b.level)), Kit.rounds(b.roundsLeft)], "Obra em andamento", UI.COLORS.gold))
	var hurt := float(b.hp) < float(b.get("maxHp", b.hp)) - 0.5
	if hurt and not working:
		var line: HBoxContainer = UI.hbox(4)
		line.add_child(UI.bar(float(b.hp), float(b.maxHp), UI.COLORS.red, Vector2(46, 7)))
		line.add_child(Kit.muted("%s/%s" % [Kit.grouped(b.hp), Kit.grouped(b.maxHp)]))
		v.add_child(line)
	var o := option_for(t, id)
	if not o.is_empty() and not working:
		if str(o.effect) != "":
			v.add_child(Kit.para("Próximo: " + str(o.effect), UI.COLORS.text2))
		v.add_child(action(panel, t, o, true))
	if hurt and not working:
		if Kit.pending({"type": "repair", "territoryId": t.id, "building": id}).is_empty():
			var rep: Button = Kit.button("Reparar", func() -> void: panel.order({"type": "repair", "territoryId": int(t.id), "building": id}, "build", "Reparo ordenado."), "hammer")
			var fix: Dictionary = b.get("repair", {})
			rep.disabled = not bool(fix.get("available", true))
			if str(fix.get("reason", "")) != "":
				UI.tip(rep, str(fix.reason))
			if fix.has("cost"):
				v.add_child(UI.cost_row(fix.cost, Game.me().get("available", {})))
			v.add_child(rep)
		else:
			v.add_child(Kit.chip("check", "Reparo ordenado", "", UI.COLORS.good_text))
	return made[0]

## Custo, prazo e botao; ou o motivo do bloqueio
static func action(panel: Node, t: Dictionary, o: Dictionary, upgrade: bool) -> Control:
	var v: VBoxContainer = UI.vbox(2)
	if not Kit.pending({"type": "build", "territoryId": t.id, "building": o.building}).is_empty():
		v.add_child(Kit.chip("check", "Ordem emitida", "Cancele em Ordens, na barra inferior.", UI.COLORS.good_text))
		return v
	var costs := HFlowContainer.new()
	costs.add_theme_constant_override("h_separation", 6)
	costs.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	costs.add_child(UI.cost_row(o.cost, Game.me().get("available", {})))
	costs.add_child(Kit.chip("hourglass", str(int(o.rounds)), "Duração: " + Kit.rounds(o.rounds)))
	if o.available:
		var line: HBoxContainer = UI.hbox(4)
		line.add_child(costs)
		var b: Button = Kit.button("Melhorar" if upgrade else "Construir", func() -> void:
			panel.order({"type": "build", "territoryId": int(t.id), "building": str(o.building)}, "build", "%s: obra ordenada." % Kit.name_of("buildings", o.building)), "", "primary")
		b.size_flags_vertical = Control.SIZE_SHRINK_END
		line.add_child(b)
		v.add_child(line)
	else:
		if str(o.reason) != "" and not (o.cost as Dictionary).is_empty():
			v.add_child(costs)
		v.add_child(Kit.reason(str(o.reason) if str(o.reason) != "" else "Indisponível."))
	return v

static func menu(panel: Node, t: Dictionary, category: String, on_category: Callable, wide := false) -> Control:
	var box: VBoxContainer = UI.vbox(4)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.add_child(Kit.tabs(Kit.CATEGORIES, category, on_category, true))
	var label_text := ""
	for c in Kit.CATEGORIES:
		if c[0] == category:
			label_text = c[1]
	box.add_child(Kit.muted(label_text))
	var list: Container
	if wide:
		var g := GridContainer.new()
		g.columns = 2
		g.add_theme_constant_override("h_separation", 5)
		g.add_theme_constant_override("v_separation", 5)
		list = g
	else:
		list = UI.vbox(4)
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var owned := {}
	for b in t.buildings:
		owned[b.type] = true
	var options: Array = (t.own.buildOptions as Array).filter(func(o: Dictionary) -> bool:
		return not owned.has(o.building) and Game.info("buildings", o.building).get("category") == category)
	options.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.available and not b.available)
	for o: Dictionary in options:
		list.add_child(_new_row(panel, t, o))
	if options.is_empty():
		box.add_child(Kit.para("Tudo desta categoria já foi erguido aqui.", UI.COLORS.text2))
	else:
		box.add_child(list)
	return box

static func _new_row(panel: Node, t: Dictionary, o: Dictionary) -> Control:
	var info := Game.info("buildings", o.building)
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(6)
	made[1].add_child(h)
	var pic := Kit.building(str(o.building), 1, Vector2(44, 40), "idle0", Game.color_of(Game.me().get("color")), str(info.get("desc", "")))
	if not o.available:
		pic.modulate = Color(0.55, 0.58, 0.66)
	h.add_child(pic)
	var v: VBoxContainer = UI.vbox(2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(v)
	v.add_child(Kit.clipped(str(info.name), UI.COLORS.ivory, true))
	v.add_child(Kit.para(str(o.effect) if str(o.effect) != "" else str(info.get("desc", "")), UI.COLORS.text2))
	v.add_child(action(panel, t, o, false))
	return made[0]
