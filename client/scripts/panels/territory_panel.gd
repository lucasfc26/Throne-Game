extends "res://scripts/panels/base.gd"
## Painel do territorio clicado: meus dominios (visao geral, obras, tropas, defesa) ou o que se sabe dos demais.
const BuildList := preload("res://scripts/panels/build_list.gd")

var tid := -1
var tab := "overview"
var category := "economy"
var recruit := {}
var defense := {}
var _defense_dirty := false
var _defense_ui := {}

func _init() -> void:
	super()
	wanted_width = 276

func opened() -> void:
	show_territory(int(args.get("territory", -1)), str(args.get("tab", tab)))

func show_territory(id: int, new_tab := "") -> void:
	if id != tid:
		_scroll_pos.clear()
		_scrolls.clear()
		recruit.clear()
		_defense_dirty = false
	tid = id
	if new_tab != "":
		tab = new_tab

func header() -> Control:
	var t := Game.territory(tid)
	var v: VBoxContainer = UI.vbox(1)
	var h: HBoxContainer = UI.hbox(6)
	var k: Dictionary = Game.kingdom(t.ownerId) if t.get("ownerId") != null else {}
	h.add_child(Kit.emblem(k, 24) if not k.is_empty() else Kit.icon("map", 16))
	var names: VBoxContainer = UI.vbox(0)
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n: Label = UI.label(str(t.get("name", "Terra desconhecida")) if t.get("vis") != "unknown" else "Terra desconhecida", "title")
	n.clip_text = true
	n.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	names.add_child(n)
	h.add_child(names)
	h.add_child(UI.close_button(close))
	v.add_child(h)
	if t.get("vis") != "unknown":
		var bits: Array[String] = []
		if t.get("biome") != null:
			bits.append(Kit.name_of("biomes", t.biome))
		if t.get("coastal"):
			bits.append("litoral")
		bits.append(str(k.name) if not k.is_empty() else "sem dono")
		if t.get("capitalOf") != null:
			bits.append("capital")
		var sub := Kit.clipped(", ".join(bits), UI.COLORS.text2)
		v.add_child(sub)
	return v

func build() -> void:
	var t := Game.territory(tid)
	if t.is_empty() or t.vis == "unknown":
		body.add_child(Kit.para("Nenhum batedor chegou até aqui. Expanda suas fronteiras, erga torres de vigia ou envie um exército para revelar estas terras."))
		return
	if not t.has("own"):
		_foreign(t)
		return
	body.add_child(Kit.tabs([["overview", "Visão"], ["build", "Obras"], ["troops", "Tropas"], ["defense", "Defesa"]], tab, func(id: String) -> void:
		reset_scroll("main")
		tab = id
		refresh()))
	var content: VBoxContainer = UI.vbox(5)
	match tab:
		"build": _build_tab(t, content)
		"troops": _troops_tab(t, content)
		"defense": _defense_tab(t, content)
		_: _overview_tab(t, content)
	body.add_child(scroller("main", content))

# --- meu territorio --------------------------------------------------------------------------------
func _overview_tab(t: Dictionary, box: VBoxContainer) -> void:
	var own: Dictionary = t.own
	var made := Kit.card()
	made[1].add_child(Kit.kv("População", Kit.grouped(t.population), UI.COLORS.ivory, "", "population"))
	var unrest := float(t.unrest) if t.unrest != null else 0.0
	var line: HBoxContainer = UI.hbox(4)
	line.add_child(Kit.icon("unrest", 16, "", "warning"))
	line.add_child(Kit.clipped("Inquietação", UI.COLORS.text2))
	line.add_child(UI.bar(unrest, 100.0, UI.COLORS.red if unrest >= 50 else (UI.COLORS.gold if unrest >= 25 else UI.COLORS.green), Vector2(60, 8)))
	line.add_child(Kit.bold("%d" % roundi(unrest)))
	UI.tip(line, "Inquietação alta provoca rebeliões. Reduza impostos, erga tavernas e igrejas ou mantenha guarnição.")
	made[1].add_child(line)
	made[1].add_child(Kit.kv("Poder defensivo", Kit.grouped(own.defensePower), UI.COLORS.ivory, "Estimativa do servidor com tropas, muralhas e torres.", "shield"))
	made[1].add_child(Kit.kv("Valor estratégico", str(int(t.strategicValue)), UI.COLORS.ivory, "Peso do território em rotas, riqueza e pontuação.", "flag"))
	made[1].add_child(Kit.kv("Espaços de construção", "%d/%d" % [int(own.slotsUsed), int(own.slotsMax)], UI.COLORS.ivory, "", "build"))
	box.add_child(made[0])
	var city: Button = Kit.button("Entrar na cidade", func() -> void: screen.open_city(tid), "castle", "primary")
	box.add_child(city)
	box.add_child(Kit.section("Produção por rodada", "forecast"))
	box.add_child(Kit.resources_flow(own.production, true))
	_deposits(t, box)
	box.add_child(Kit.section("Guarnição (%s)" % Kit.grouped(Kit.count(t.garrison)), "sword"))
	box.add_child(Kit.units_flow(t.garrison, Game.color_of(Game.me().color), "Sem guarnição: o território está indefeso."))
	var row: HBoxContainer = UI.hbox(4)
	var go: Button = Kit.button("Marchar daqui", func() -> void: screen.open_panel("army", {"tab": "march", "from": tid}), "march")
	go.disabled = Kit.count(t.garrison) == 0
	go.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(go)
	var rec: Button = Kit.button("Recrutar", func() -> void:
		tab = "troops"
		refresh(), "recruit")
	rec.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(rec)
	box.add_child(row)
	_wounded_training(own, box)
	_events(box)
	_dungeons(box)

func _deposits(t: Dictionary, box: VBoxContainer) -> void:
	var flow := HFlowContainer.new()
	flow.add_theme_constant_override("h_separation", 7)
	for id in Kit.RES:
		if t.deposits.has(id):
			var m := float(t.deposits[id])
			flow.add_child(Kit.chip(id, "x" + Kit.decimal(m), "%s: riqueza natural de %s" % [Kit.name_of("resources", id), Kit.percent(m)], UI.COLORS.good_text if m > 1.05 else (UI.COLORS.bad_text if m < 0.95 else UI.COLORS.ivory)))
	if flow.get_child_count() > 0:
		box.add_child(Kit.section("Riquezas da terra", "mine"))
		box.add_child(flow)

func _wounded_training(own: Dictionary, box: VBoxContainer) -> void:
	if Kit.count(own.wounded) > 0:
		box.add_child(Kit.section("Feridos (%s)" % Kit.grouped(Kit.count(own.wounded)), "heal"))
		box.add_child(Kit.units_flow(own.wounded, Color("#8E9194")))
	if not (own.training as Array).is_empty():
		box.add_child(Kit.section("Em treinamento", "hourglass"))
		for q in own.training:
			var h: HBoxContainer = UI.hbox(5)
			h.add_child(Kit.figure("units", str(q.unit), Game.color_of(Game.me().color), Vector2(30, 28)))
			h.add_child(Kit.clipped("%s %s" % [Kit.grouped(q.count), Kit.name_of("units", q.unit)]))
			h.add_child(Kit.text(Kit.rounds(q.roundsLeft), UI.COLORS.gold))
			box.add_child(h)

func _events(box: VBoxContainer) -> void:
	for e in Game.view.get("events", []):
		if e.territoryId != null and int(e.territoryId) == tid:
			var made := Kit.card()
			made[1].add_child(Kit.bold(str(e.name), UI.COLORS.gold))
			made[1].add_child(Kit.para(str(e.text)))
			made[1].add_child(Kit.muted("Termina em " + Kit.rounds(e.roundsLeft)))
			box.add_child(made[0])

func _dungeons(box: VBoxContainer) -> void:
	for d in Game.view.get("dungeons", []):
		if int(d.territoryId) != tid:
			continue
		box.add_child(Kit.section("Masmorra", "dungeon"))
		var made := Kit.card()
		var h: HBoxContainer = UI.hbox(6)
		var pic := TextureRect.new()
		pic.material = Art.team_material(Color("#B5483A"))
		pic.texture = Art.piece("dungeons", "cleared" if d.cleared and Art.has("dungeons", "cleared") else str(d.type))
		pic.custom_minimum_size = Vector2(48, 48)
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		h.add_child(pic)
		var v: VBoxContainer = UI.vbox(2)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.add_child(Kit.clipped(str(d.name), UI.COLORS.ivory, true))
		var skulls: HBoxContainer = UI.hbox(0)
		for i in int(d.difficulty):
			skulls.add_child(Kit.icon("skull", 16, "Dificuldade %d" % int(d.difficulty), "warning"))
		v.add_child(skulls)
		h.add_child(v)
		made[1].add_child(h)
		if d.cleared:
			made[1].add_child(Kit.muted("Saqueada. Criaturas voltam em %s." % Kit.rounds(d.respawnRounds)))
		elif d.expedition != null:
			made[1].add_child(Kit.para("%d aventureiros lá dentro, retorno em %s." % [int(d.expedition.adventurers), Kit.rounds(d.expedition.roundsLeft)], UI.COLORS.gold))
		else:
			var b: Button = Kit.button("Preparar expedição", func() -> void: screen.open_panel("explore", {"dungeon": d.id}), "torch")
			b.disabled = not d.available
			made[1].add_child(b)
			if not d.available:
				made[1].add_child(Kit.reason(str(d.reason)))
		box.add_child(made[0])

func _build_tab(t: Dictionary, box: VBoxContainer) -> void:
	box.add_child(Kit.kv("Espaços usados", "%d de %d" % [int(t.own.slotsUsed), int(t.own.slotsMax)], UI.COLORS.ivory, "Melhorar o castelo abre novos espaços.", "build"))
	box.add_child(Kit.section("Erguer", "hammer"))
	box.add_child(BuildList.menu(self, t, category, func(id: String) -> void:
		category = id
		refresh()))
	box.add_child(Kit.section("De pé", "castle"))
	box.add_child(BuildList.existing(self, t))

func _troops_tab(t: Dictionary, box: VBoxContainer) -> void:
	var color := Game.color_of(Game.me().color)
	box.add_child(Kit.section("Guarnição (%s)" % Kit.grouped(Kit.count(t.garrison)), "sword"))
	box.add_child(Kit.units_flow(t.garrison, color, "Sem tropas."))
	_wounded_training(t.own, box)
	box.add_child(Kit.section("Recrutar", "recruit"))
	var options: Array = (t.own.recruitOptions as Array).duplicate()
	options.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.available and not b.available)
	for o: Dictionary in options:
		box.add_child(_recruit_row(t, o, color))

func _recruit_row(t: Dictionary, o: Dictionary, color: Color) -> Control:
	var info := Game.info("units", o.unit)
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(6)
	made[1].add_child(h)
	var pic := Kit.figure("units", str(o.unit), color, Vector2(40, 38), "idle", str(info.get("desc", "")))
	if not o.available:
		pic.modulate = Color(0.5, 0.53, 0.6)
	h.add_child(pic)
	var v: VBoxContainer = UI.vbox(1)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(v)
	v.add_child(Kit.clipped(str(info.name), UI.COLORS.ivory, true))
	var stats: HBoxContainer = UI.hbox(6)
	stats.add_child(Kit.chip("sword", Kit.decimal(info.get("attack", 0), 0 if is_equal_approx(fmod(float(info.get("attack", 0)), 1.0), 0.0) else 1), "Ataque"))
	stats.add_child(Kit.chip("shield", Kit.decimal(info.get("defense", 0), 0), "Defesa"))
	stats.add_child(Kit.chip("hp", str(int(info.get("hp", 0))), "Vida"))
	stats.add_child(Kit.chip("hourglass", str(int(o.rounds)), "Treino: " + Kit.rounds(o.rounds)))
	v.add_child(stats)
	if not o.available:
		made[1].add_child(Kit.reason(str(o.reason) if str(o.reason) != "" else "Indisponível."))
		return made[0]
	var maximum := int(o.max)
	var chosen := clampi(int(recruit.get(o.unit, mini(maximum, 10))), mini(1, maximum), maximum)
	recruit[o.unit] = chosen
	var line: HBoxContainer = UI.hbox(4)
	var amount := Kit.bold(Kit.grouped(chosen))
	amount.custom_minimum_size.x = 30
	amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var costs: VBoxContainer = UI.vbox(0)
	costs.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	costs.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var button: Button = Kit.button("Recrutar", func() -> void:
		var n := int(recruit[o.unit])
		if await order({"type": "recruit", "territoryId": int(t.id), "unit": str(o.unit), "count": n}, "recruit", "%s %s em treinamento." % [Kit.grouped(n), str(info.get("plural", info.name)).to_lower()]):
			recruit.erase(o.unit), "", "primary")
	var most: Button = Kit.button("Máx.")
	var update := func() -> void:
		var n := int(recruit[o.unit])
		most.disabled = n >= int(maximum)
		amount.text = Kit.grouped(n)
		UI.clear(costs)
		var total := {}
		for r in o.cost:
			total[r] = float(o.cost[r]) * n
		costs.add_child(UI.cost_row(total, Game.me().available))
		button.disabled = n <= 0
	var s := Kit.slider(1, maximum, chosen, func(x: float) -> void:
		recruit[o.unit] = int(x)
		update.call())
	line.add_child(s)
	line.add_child(amount)
	most.pressed.connect(func() -> void: s.value = maximum)
	UI.tip(most, "Limite atual: %s" % Kit.grouped(maximum))
	line.add_child(most)
	made[1].add_child(line)
	var end: HBoxContainer = UI.hbox(4)
	end.add_child(costs)
	end.add_child(button)
	made[1].add_child(end)
	update.call()
	return made[0]

func _defense_tab(t: Dictionary, box: VBoxContainer) -> void:
	if not _defense_dirty:
		defense = (t.own.defense as Dictionary).duplicate()
	_defense_ui.clear()
	box.add_child(Kit.para("Divida a guarnição entre os postos. A soma é sempre 100%.", UI.COLORS.text2))
	for post in Kit.POSTS:
		var id: String = post[0]
		var made := Kit.card()
		var h: HBoxContainer = UI.hbox(4)
		h.add_child(Kit.icon({"outer": "field", "walls": "walls", "keep": "castle", "reserve": "reserve"}[id], 16, "", "shield"))
		h.add_child(Kit.clipped(post[1], UI.COLORS.ivory, true))
		var value := Kit.bold("", UI.COLORS.gold)
		h.add_child(value)
		made[1].add_child(h)
		var s := Kit.slider(0, 100, float(defense[id]), _balance.bind(id), 1.0)
		made[1].add_child(s)
		UI.tip(made[0], post[2])
		_defense_ui[id] = [s, value]
		box.add_child(made[0])
	_refresh_defense()
	box.add_child(Kit.section("Postura", "strategy"))
	var desc := Kit.para(str(Game.info("defenseStrategies", defense.strategy).get("desc", "")), UI.COLORS.text2)
	box.add_child(Kit.option(Kit.catalog_options("defenseStrategies"), str(defense.strategy), func(id: String) -> void:
		defense.strategy = id
		_defense_dirty = true
		desc.text = str(Game.info("defenseStrategies", id).get("desc", ""))))
	box.add_child(desc)
	box.add_child(Kit.section("General no comando", "general"))
	var options := [["", "Nenhum", ""]]
	for g in Game.view.get("generals", []):
		if g.ownerId == Game.me().id and g.status == "ready":
			options.append([g.id, "%s (%s, nível %d)" % [g.name, Kit.name_of("traits", g.trait), int(g.level)], ""])
	box.add_child(Kit.option(options, str(defense.get("generalId", "")), func(id: String) -> void:
		_defense_dirty = true
		if id == "":
			defense.erase("generalId")
		else:
			defense["generalId"] = id))
	var pending := not Kit.pending({"type": "defense", "territoryId": tid}).is_empty()
	box.add_child(Kit.button("Aplicar plano de defesa", _send_defense, "shield", "primary"))
	if pending:
		box.add_child(Kit.chip("check", "Plano enviado nesta rodada", "", UI.COLORS.good_text))

## Quatro controles ligados: o que um ganha sai dos outros na proporcao que tinham
func _balance(value: float, id: String) -> void:
	_defense_dirty = true
	var others: Array[String] = []
	var total := 0
	for post in Kit.POSTS:
		if post[0] != id:
			others.append(post[0])
			total += int(defense[post[0]])
	defense[id] = int(value)
	var left := 100 - int(value)
	var given := 0
	for i in others.size():
		var share := 0
		if i == others.size() - 1:
			share = left - given
		else:
			share = roundi(float(left) * (float(defense[others[i]]) / total if total > 0 else 1.0 / others.size()))
			share = clampi(share, 0, left - given)
		defense[others[i]] = share
		given += share
	_refresh_defense()

func _refresh_defense() -> void:
	for id in _defense_ui:
		(_defense_ui[id][0] as HSlider).set_value_no_signal(float(defense[id]))
		(_defense_ui[id][1] as Label).text = "%d%%" % int(defense[id])

func _send_defense() -> void:
	var o := {"type": "defense", "territoryId": tid, "strategy": str(defense.strategy)}
	for post in Kit.POSTS:
		o[post[0]] = int(defense[post[0]])
	if defense.get("generalId") != null and str(defense.generalId) != "":
		o["generalId"] = str(defense.generalId)
	if await order(o, "shield", "Plano de defesa atualizado."):
		_defense_dirty = false
		refresh()

# --- territorio alheio ou neutro -------------------------------------------------------------------
func _foreign(t: Dictionary) -> void:
	var box: VBoxContainer = UI.vbox(5)
	var k: Dictionary = Game.kingdom(t.ownerId) if t.ownerId != null else {}
	var made := Kit.card()
	if t.vis == "visible":
		made[1].add_child(Kit.chip("eye", "Sob vigilância: informação atual", "", UI.COLORS.good_text))
	else:
		var age := int(Game.view.round) - int(t.asOf) if t.asOf != null else 0
		made[1].add_child(Kit.chip("fog", "Relato de %s atrás" % Kit.rounds(age) if age > 0 else "Relato desta rodada", "Fora do alcance da sua visão: a situação pode ter mudado.", UI.COLORS.gold))
	if not k.is_empty():
		var h: HBoxContainer = UI.hbox(4)
		h.add_child(Kit.icon(Kit.RELATION_ICON.get(k.relation, "diplomacy"), 16, "", "diplomacy"))
		h.add_child(Kit.clipped("%s, de %s" % [k.name, k.rulerName]))
		h.add_child(Kit.text(Kit.RELATION.get(k.relation, ""), UI.COLORS[Kit.RELATION_COLOR.get(k.relation, "text2")]))
		made[1].add_child(h)
	else:
		made[1].add_child(Kit.para("Povo independente, sem reino que o proteja.", UI.COLORS.text2))
	made[1].add_child(Kit.kv("População", Kit.grouped(t.population) if t.population != null else "?", UI.COLORS.ivory, "", "population"))
	made[1].add_child(Kit.kv("Valor estratégico", str(int(t.strategicValue)), UI.COLORS.ivory, "", "flag"))
	box.add_child(made[0])
	box.add_child(Kit.section("Guarnição", "sword"))
	if t.garrison != null:
		box.add_child(Kit.units_flow(t.garrison, Game.color_of(k.get("color")), "Sem tropas."))
	else:
		box.add_child(Kit.para(str(t.garrisonHint) if str(t.garrisonHint) != "" else "Força desconhecida. Um espião pode descobrir.", UI.COLORS.ivory))
	var actions: VBoxContainer = UI.vbox(4)
	var friendly: bool = not k.is_empty() and k.relation in ["alliance", "vassal", "overlord"]
	var attack: Button = Kit.button("Reforçar aliado" if friendly else "Atacar", func() -> void:
		screen.open_panel("army", {"tab": "march", "to": tid, "mode": "reinforce" if friendly else "attack"}), "reinforce" if friendly else "sword", "normal" if friendly else "danger")
	actions.add_child(attack)
	if not k.is_empty():
		var row: HBoxContainer = UI.hbox(4)
		for b: Button in [
			Kit.button("Espionar", func() -> void: screen.open_panel("spy", {"target": k.id, "territory": tid}), "spy"),
			Kit.button("Diplomacia", func() -> void: screen.open_panel("diplomacy", {"kingdom": k.id}), "diplomacy"),
		]:
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(b)
		actions.add_child(row)
	box.add_child(actions)
	box.add_child(Kit.section("Construções conhecidas", "castle"))
	if (t.buildings as Array).is_empty():
		box.add_child(Kit.muted("Nada avistado."))
	else:
		var flow := HFlowContainer.new()
		flow.add_theme_constant_override("h_separation", 3)
		flow.add_theme_constant_override("v_separation", 3)
		for b in t.buildings:
			var p := PanelContainer.new()
			p.theme_type_variation = "SlotPanel"
			var v: VBoxContainer = UI.vbox(1)
			v.add_child(Kit.building(str(b.type), int(b.level), Vector2(46, 40), BuildList.state_of(b), Game.color_of(k.get("color"))))
			var c := CenterContainer.new()
			c.add_child(Kit.pips(int(b.level), int(Game.info("buildings", b.type).get("maxLevel", 3))))
			v.add_child(c)
			p.add_child(v)
			UI.tip(p, "%s, nível %d" % [Kit.name_of("buildings", b.type), int(b.level)])
			flow.add_child(p)
		box.add_child(flow)
	_deposits(t, box)
	_events(box)
	_dungeons(box)
	body.add_child(scroller("foreign", box))
