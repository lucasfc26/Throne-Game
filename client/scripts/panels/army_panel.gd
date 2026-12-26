extends "res://scripts/panels/base.gd"
## Sala de guerra: exercitos em campo, generais e a montagem de uma marcha com previa ao vivo do servidor.
var tab := "armies"
var draft := {}
var preview := {}
var _preview_box: VBoxContainer
var _total: Label
var _send: Button
var _timer: Timer
var _serial := 0

func _init() -> void:
	super()
	title = "Sala de guerra"
	icon_id = "army"
	wanted_width = 344
	_timer = Timer.new()
	_timer.one_shot = true
	_timer.wait_time = 0.22
	_timer.timeout.connect(_ask_preview)

func opened() -> void:
	_new_draft()
	apply_args(args)

func closing() -> void:
	screen.end_pick()
	screen.map_view.show_preview([])

func _new_draft() -> void:
	draft = {"army": "", "from": -1, "units": {}, "general": "", "to": -1, "mode": "attack", "strategy": "balanced", "conquest": "annex", "provisions": 0}
	preview = {}

func apply_args(a: Dictionary) -> void:
	tab = str(a.get("tab", tab))
	if a.has("army"):
		draft.army = str(a.army)
		draft.from = -1
		draft.mode = str(a.get("mode", "attack"))
	if a.has("from"):
		draft.from = int(a.from)
		draft.army = ""
		draft.units = {}
	if a.has("to"):
		draft.to = int(a.to)
		draft.mode = str(a.get("mode", draft.mode))
		if draft.from < 0 and draft.army == "":
			_nearest_source()
	_schedule()

## Escolhe como origem a guarnicao mais proxima do alvo, so para poupar cliques
func _nearest_source() -> void:
	var best := 1.0e9
	for t in _sources():
		var d: float = (screen.map_view.data.center_px(int(t.id)) as Vector2).distance_to(screen.map_view.data.center_px(draft.to))
		if d < best:
			best = d
			draft.from = int(t.id)

func _sources() -> Array:
	return Game.view.territories.filter(func(t: Dictionary) -> bool: return t.has("own") and Kit.count(t.garrison) > 0)

func _mine() -> Array:
	return Game.view.armies.filter(func(a: Dictionary) -> bool: return a.mine)

func build() -> void:
	if _timer.get_parent() == null:
		add_child(_timer)
	body.add_child(Kit.tabs([["armies", "Exércitos"], ["generals", "Generais"], ["march", "Marcha"]], tab, func(id: String) -> void:
		reset_scroll("main")
		tab = id
		if id != "march":
			screen.map_view.show_preview([])
		refresh()))
	var box: VBoxContainer = UI.vbox(5)
	match tab:
		"generals": _generals(box)
		"march": _march(box)
		_: _armies(box)
	body.add_child(scroller("main", box))
	if tab == "march":
		body.add_child(_footer())

func refresh() -> void:
	if _timer.get_parent() == self:
		remove_child(_timer)
	super()

# --- exercitos -------------------------------------------------------------------------------------
func _armies(box: VBoxContainer) -> void:
	var me := Game.me()
	var sum: HBoxContainer = UI.hbox(10)
	sum.add_child(Kit.chip("army", Kit.grouped(me.armySize), "Total de soldados do reino"))
	sum.add_child(Kit.chip("flag", str(_mine().size()), "Exércitos em campo"))
	var compose: Button = Kit.button("Nova marcha", func() -> void:
		_new_draft()
		tab = "march"
		refresh(), "plus", "primary")
	compose.size_flags_horizontal = Control.SIZE_EXPAND | Control.SIZE_SHRINK_END
	sum.add_child(compose)
	box.add_child(sum)
	if _mine().is_empty():
		box.add_child(Kit.para("Nenhum exército em campo. As tropas aguardam nas guarnições: monte uma marcha para movê-las.", UI.COLORS.text2))
	for a: Dictionary in _mine():
		box.add_child(_army_card(a))
	var others: Array = Game.view.armies.filter(func(a: Dictionary) -> bool: return not a.mine)
	if not others.is_empty():
		box.add_child(Kit.section("Avistados", "eye"))
		for a: Dictionary in others:
			var h: HBoxContainer = UI.hbox(5)
			h.add_child(Kit.figure("units", str(a.lead), Game.color_of(a.color), Vector2(32, 30)))
			var v: VBoxContainer = UI.vbox(0)
			v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			v.add_child(Kit.clipped("%s, %s" % [a.name, Game.kingdom(a.ownerId).get("name", "sem bandeira")]))
			v.add_child(Kit.clipped("%s em %s" % [str(a.sizeHint), Game.territory(int(a.territoryId)).get("name", "?")], UI.COLORS.text2))
			h.add_child(v)
			h.add_child(UI.icon_button(Kit.ic("eye"), "Ver no mapa", func() -> void: screen.focus_territory(int(a.territoryId))))
			box.add_child(h)

func _army_card(a: Dictionary) -> Control:
	var made := Kit.card()
	var top: HBoxContainer = UI.hbox(4)
	top.add_child(Kit.icon("flag"))
	top.add_child(Kit.clipped(str(a.name), UI.COLORS.title, true))
	top.add_child(Kit.bold(Kit.grouped(a.size)))
	top.add_child(UI.icon_button(Kit.ic("eye"), "Ver no mapa", func() -> void: screen.focus_territory(int(a.territoryId))))
	made[1].add_child(top)
	var place: String = str(Game.territory(int(a.territoryId)).get("name", "?"))
	var path: Variant = a.path
	var status: String = Kit.MODE_NAMES.get(str(a.mode), "Acampado")
	if int(a.siegeRounds) > 0:
		status = "Sitiando há " + Kit.rounds(a.siegeRounds)
	if path is Array and not (path as Array).is_empty():
		made[1].add_child(Kit.para("%s: de %s para %s, chega em %s." % [status, place, Game.territory(int(path[-1])).get("name", "?"), Kit.rounds(a.eta if a.eta != null else 1)], UI.COLORS.text2))
	else:
		made[1].add_child(Kit.para("%s em %s." % [status, place], UI.COLORS.text2))
	made[1].add_child(Kit.units_flow(a.units, Game.color_of(a.color)))
	var facts := HFlowContainer.new()
	facts.add_theme_constant_override("h_separation", 9)
	if a.morale != null:
		facts.add_child(Kit.chip("morale", str(roundi(float(a.morale))), "Moral do exército", UI.COLORS.good_text if float(a.morale) >= 50 else UI.COLORS.bad_text))
	if a.provisions != null:
		facts.add_child(Kit.chip("food", "%s (%s/rodada)" % [Kit.grouped(a.provisions), Kit.grouped(a.foodPerRound)], "Provisões levadas e consumo por rodada"))
	facts.add_child(Kit.chip("check" if a.supplied else "warning", "Abastecido" if a.supplied else "Sem suprimentos", "Fora de rota de suprimento o exército consome provisões e depois sofre atrito.", UI.COLORS.good_text if a.supplied else UI.COLORS.bad_text))
	if a.generalId != null:
		facts.add_child(Kit.chip("general", str(Game.general(a.generalId).get("name", "?")), "General no comando"))
	made[1].add_child(facts)
	var row: HBoxContainer = UI.hbox(4)
	var move: Button = Kit.button("Nova ordem", func() -> void:
		_new_draft()
		apply_args({"tab": "march", "army": a.id})
		refresh(), "march")
	move.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(move)
	if path is Array and not (path as Array).is_empty():
		var halt: Button = Kit.button("Deter", func() -> void: order({"type": "halt", "armyId": str(a.id)}, "horn", "%s vai parar." % a.name), "pause")
		halt.disabled = not Kit.pending({"type": "halt", "armyId": a.id}).is_empty()
		row.add_child(halt)
	made[1].add_child(row)
	return made[0]

# --- generais --------------------------------------------------------------------------------------
func _generals(box: VBoxContainer) -> void:
	var me := Game.me()
	var mine: Array = Game.view.generals.filter(func(g: Dictionary) -> bool: return g.ownerId == me.id)
	for g: Dictionary in mine:
		var made := Kit.card()
		var h: HBoxContainer = UI.hbox(7)
		h.add_child(Kit.portrait(int(g.portrait)))
		var v: VBoxContainer = UI.vbox(2)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var top: HBoxContainer = UI.hbox(4)
		top.add_child(Kit.clipped(str(g.name), UI.COLORS.title, true))
		top.add_child(Kit.text("Nível %d" % int(g.level), UI.COLORS.gold))
		v.add_child(top)
		var trait_info := Game.info("traits", g.trait)
		v.add_child(Kit.chip("trait_" + str(g.trait), str(trait_info.name), str(trait_info.desc)))
		var where := ""
		for a in _mine():
			if a.generalId == g.id:
				where = "comanda " + str(a.name)
		var color: Color = {"ready": UI.COLORS.good_text, "wounded": UI.COLORS.gold}.get(g.status, UI.COLORS.bad_text)
		var status: String = Kit.STATUS.get(g.status, "")
		if g.status == "wounded":
			status += ", volta em " + Kit.rounds(g.recoverRounds)
		elif where != "":
			status = "Em campo, " + where
		v.add_child(Kit.para(status, color))
		h.add_child(v)
		made[1].add_child(h)
		made[1].add_child(Kit.para(str(trait_info.desc), UI.COLORS.text2))
		for e in (g.history as Array).slice(-3):
			made[1].add_child(Kit.para("Rodada %d: %s" % [int(e.round), e.text], UI.COLORS.text2))
		box.add_child(made[0])
	if mine.is_empty():
		box.add_child(Kit.para("Nenhum general a seu serviço.", UI.COLORS.text2))
	box.add_child(Kit.section("Contratar", "plus"))
	var hire: Dictionary = me.hireGeneral
	var made := Kit.card()
	made[1].add_child(Kit.para("Um novo comandante chega com característica própria. Generais melhoram ataque, defesa e moral, ganham experiência e podem ser feridos, capturados ou mortos.", UI.COLORS.text2))
	var row: HBoxContainer = UI.hbox(6)
	var cost: HBoxContainer = UI.cost_row(hire.cost, me.available)
	cost.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(cost)
	var pending := not Kit.pending({"type": "hire_general"}).is_empty()
	var b: Button = Kit.button("Contratado" if pending else "Contratar", func() -> void: order({"type": "hire_general"}, "coins", "Um general virá na próxima rodada."), "", "primary")
	b.disabled = pending or not hire.available
	row.add_child(b)
	made[1].add_child(row)
	if not hire.available and not pending:
		made[1].add_child(Kit.reason(str(hire.reason)))
	box.add_child(made[0])

# --- compor marcha ---------------------------------------------------------------------------------
func _source_units() -> Dictionary:
	if draft.army != "":
		for a in _mine():
			if a.id == draft.army:
				return a.units if a.units != null else {}
		return {}
	var t := Game.territory(int(draft.from))
	return t.garrison if t.get("garrison") != null else {}

func _march(box: VBoxContainer) -> void:
	var color := Game.color_of(Game.me().color)
	var sources := []
	for t in _sources():
		sources.append(["t%d" % int(t.id), "Guarnição de %s (%s)" % [t.name, Kit.grouped(Kit.count(t.garrison))]])
	for a in _mine():
		sources.append(["a" + str(a.id), "%s, em %s (%s)" % [a.name, Game.territory(int(a.territoryId)).get("name", "?"), Kit.grouped(a.size)]])
	if sources.is_empty():
		box.add_child(Kit.para("Você não tem tropas disponíveis. Recrute em um dos seus territórios.", UI.COLORS.text2))
		return
	var current := "a" + str(draft.army) if draft.army != "" else "t%d" % int(draft.from)
	if not sources.any(func(s: Array) -> bool: return s[0] == current):
		current = sources[0][0]
		_set_source(current)
	box.add_child(Kit.section("De onde", "flag"))
	box.add_child(Kit.option(sources, current, func(id: String) -> void:
		_set_source(id)
		refresh()
		_schedule()))
	var units := _source_units()
	if draft.army != "":
		box.add_child(Kit.units_flow(units, color))
	else:
		if (draft.units as Dictionary).is_empty():
			for u in units:
				draft.units[u] = int(units[u])
		for u in units:
			if int(units[u]) <= 0:
				continue
			box.add_child(_unit_slider(str(u), int(units[u]), color))
		var quick: HBoxContainer = UI.hbox(4)
		for q in [["Todos", 1.0], ["Metade", 0.5], ["Nenhum", 0.0]]:
			var b: Button = Kit.button(q[0], func() -> void:
				for u in units:
					draft.units[u] = floori(int(units[u]) * float(q[1]))
				refresh()
				_schedule())
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			quick.add_child(b)
		box.add_child(quick)
		_general_choice(box)
	box.add_child(Kit.section("Para onde", "map"))
	var to := Game.territory(int(draft.to))
	var row: HBoxContainer = UI.hbox(4)
	row.add_child(Kit.clipped(str(to.name) if not to.is_empty() and to.vis != "unknown" else ("Terra desconhecida" if not to.is_empty() else "Nenhum destino"), UI.COLORS.ivory if not to.is_empty() else UI.COLORS.text2, true))
	row.add_child(Kit.button("Escolher no mapa", func() -> void:
		screen.begin_pick("Clique no território de destino", func(id: int) -> void:
			draft.to = id
			_suggest_mode()
			refresh()
			_schedule()), "map", "primary" if to.is_empty() else "normal"))
	box.add_child(row)
	box.add_child(Kit.tabs(Kit.MODES, str(draft.mode), func(id: String) -> void:
		draft.mode = id
		refresh()
		_schedule()))
	box.add_child(Kit.para({"attack": "Combate quem estiver no destino e toma o castelo.", "move": "Avança e acampa sem atacar quem não está em guerra com você.", "ambush": "Esconde-se ao chegar e surpreende quem passar.", "reinforce": "Junta-se à guarnição do destino."}[draft.mode], UI.COLORS.text2))
	if draft.mode == "attack":
		box.add_child(Kit.section("Estratégia", "strategy_" + str(draft.strategy)))
		var desc := Kit.para(str(Game.info("attackStrategies", draft.strategy).get("desc", "")), UI.COLORS.text2)
		box.add_child(Kit.option(Kit.catalog_options("attackStrategies"), str(draft.strategy), func(id: String) -> void:
			draft.strategy = id
			desc.text = str(Game.info("attackStrategies", id).get("desc", ""))
			_schedule()))
		box.add_child(desc)
		box.add_child(Kit.section("Se o reino cair", "crown"))
		box.add_child(Kit.tabs([["annex", "Anexar"], ["vassalize", "Vassalizar"]], str(draft.conquest), func(id: String) -> void:
			draft.conquest = id
			refresh()))
		box.add_child(Kit.para("Anexar toma as terras para você." if draft.conquest == "annex" else "O reino derrotado continua, paga tributo e segue você.", UI.COLORS.text2))
	box.add_child(Kit.section("Provisões extras", "food"))
	var have := int(Game.me().available.get("food", 0))
	var line: HBoxContainer = UI.hbox(5)
	var amount := Kit.bold(Kit.grouped(draft.provisions))
	amount.custom_minimum_size.x = 36
	amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	line.add_child(Kit.slider(0, have, minf(float(draft.provisions), have), func(x: float) -> void:
		draft.provisions = int(x)
		amount.text = Kit.grouped(x)
		_schedule(), 10.0 if have >= 100 else 1.0))
	line.add_child(amount)
	UI.tip(line, "Alimento levado do reino. Protege contra o atrito em campanha longa, fora das rotas de suprimento.")
	box.add_child(line)

func _general_choice(box: VBoxContainer) -> void:
	box.add_child(Kit.section("General", "general"))
	var busy := {}
	for a in _mine():
		if a.generalId != null:
			busy[a.generalId] = true
	var options := [["", "Sem general", ""]]
	for g in Game.view.get("generals", []):
		if g.ownerId == Game.me().id and g.status == "ready" and not busy.has(g.id):
			options.append([g.id, "%s (%s, nível %d)" % [g.name, Kit.name_of("traits", g.trait), int(g.level)], Game.info("traits", g.trait).get("desc", "")])
	box.add_child(Kit.option(options, str(draft.general), func(id: String) -> void:
		draft.general = id
		_schedule()))

func _set_source(id: String) -> void:
	draft.units = {}
	draft.army = id.substr(1) if id.begins_with("a") else ""
	draft.from = int(id.substr(1)) if id.begins_with("t") else -1

func _suggest_mode() -> void:
	var t := Game.territory(int(draft.to))
	if t.has("own"):
		draft.mode = "reinforce"
	elif draft.mode == "reinforce":
		draft.mode = "attack"

func _unit_slider(u: String, maximum: int, color: Color) -> Control:
	var info := Game.info("units", u)
	var h: HBoxContainer = UI.hbox(5)
	h.add_child(Kit.figure("units", u, color, Vector2(32, 30), "idle", "%s\n%s" % [info.name, info.get("desc", "")]))
	var v: VBoxContainer = UI.vbox(0)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var top: HBoxContainer = UI.hbox(4)
	top.add_child(Kit.clipped(str(info.name)))
	var value := Kit.bold("%s / %s" % [Kit.grouped(draft.units.get(u, 0)), Kit.grouped(maximum)])
	top.add_child(value)
	v.add_child(top)
	v.add_child(Kit.slider(0, maximum, float(draft.units.get(u, 0)), func(x: float) -> void:
		draft.units[u] = int(x)
		value.text = "%s / %s" % [Kit.grouped(x), Kit.grouped(maximum)]
		_schedule()))
	h.add_child(v)
	return h

func _footer() -> Control:
	var made := Kit.card()
	_preview_box = UI.vbox(3)
	made[1].add_child(_preview_box)
	_send = Kit.button("Dar a ordem de marcha", _submit, "horn", "primary")
	made[1].add_child(_send)
	_show_preview()
	return made[0]

func _order() -> Dictionary:
	var o := {"type": "march", "toTerritoryId": int(draft.to), "mode": str(draft.mode), "strategy": str(draft.strategy), "onConquest": str(draft.conquest), "provisions": int(draft.provisions)}
	if draft.army != "":
		o["armyId"] = str(draft.army)
	else:
		o["fromTerritoryId"] = int(draft.from)
		var units := {}
		for u in draft.units:
			if int(draft.units[u]) > 0:
				units[u] = int(draft.units[u])
		o["units"] = units
		if str(draft.general) != "":
			o["generalId"] = str(draft.general)
	return o

func _ready_to_send() -> bool:
	return int(draft.to) >= 0 and (draft.army != "" or Kit.count(draft.units) > 0)

func _schedule() -> void:
	if tab == "march" and _timer.is_inside_tree():
		_timer.start()
	elif tab == "march":
		_later.call_deferred()

func _later() -> void:
	if _timer.is_inside_tree():
		_timer.start()

func _ask_preview() -> void:
	if not _ready_to_send():
		preview = {}
		_show_preview()
		return
	_serial += 1
	var mine := _serial
	var res: Dictionary = await screen.request("preview.march", {"order": _order()})
	if mine != _serial or not is_inside_tree():
		return
	preview = res.data if res.ok else {"ok": false, "error": res.message}
	_show_preview()

func _show_preview() -> void:
	if tab != "march" or _preview_box == null or not is_instance_valid(_preview_box):
		return
	UI.clear(_preview_box)
	_send.disabled = not _ready_to_send() or preview.get("ok") == false
	if preview.is_empty():
		_preview_box.add_child(Kit.para("Escolha tropas e destino para ver rota, prazo e riscos.", UI.COLORS.text2))
		screen.map_view.show_preview([])
		return
	if not preview.get("ok", false):
		_preview_box.add_child(Kit.reason(str(preview.get("error", "Marcha impossível."))))
		screen.map_view.show_preview([])
		return
	screen.map_view.show_preview(_full_path(preview.path), draft.mode == "attack")
	var facts := HFlowContainer.new()
	facts.add_theme_constant_override("h_separation", 10)
	facts.add_child(Kit.chip("clock", Kit.rounds(preview.rounds), "Tempo de marcha"))
	facts.add_child(Kit.chip("food", "%s (%s/rodada)" % [Kit.grouped(preview.foodTotal), Kit.grouped(preview.foodPerRound)], "Alimento consumido na campanha"))
	facts.add_child(Kit.chip("speed", Kit.decimal(preview.speed), "Velocidade da unidade mais lenta"))
	_preview_box.add_child(facts)
	if not (preview.terrain as Array).is_empty():
		_preview_box.add_child(Kit.para("Terreno: " + ", ".join(PackedStringArray(preview.terrain)), UI.COLORS.text2))
	for r in (preview.risks as Array).slice(0, 3):
		var h: HBoxContainer = UI.hbox(3)
		h.add_child(Kit.icon("warning"))
		h.add_child(Kit.para(str(r), UI.COLORS.gold))
		_preview_box.add_child(h)
	var e: Variant = preview.get("estimate")
	if e is Dictionary:
		var chance := float(e.chance)
		chance = chance / 100.0 if chance > 1.0 else chance
		var c: Color = UI.COLORS.green if chance >= 0.6 else (UI.COLORS.gold if chance >= 0.4 else UI.COLORS.red)
		var line: HBoxContainer = UI.hbox(5)
		line.add_child(Kit.text("Vitória"))
		var bar: ProgressBar = UI.bar(chance, 1.0, c, Vector2(80, 10))
		bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		line.add_child(bar)
		line.add_child(Kit.bold(Kit.percent(chance)))
		UI.tip(line, "Poder estimado: %s contra %s.\n%s" % [Kit.grouped(e.myPower), Kit.grouped(e.enemyPower), "\n".join(PackedStringArray(e.notes))])
		_preview_box.add_child(line)
		_preview_box.add_child(Kit.muted("Poder %s contra %s, confiança %s" % [Kit.grouped(e.myPower), Kit.grouped(e.enemyPower), {"baixa": "baixa", "media": "média", "alta": "alta"}.get(e.confidence, e.confidence)]))

## A previa lista so os proximos territorios: junta a origem para desenhar a seta inteira
func _full_path(path: Array) -> Array:
	var from := int(draft.from)
	for a in _mine():
		if a.id == draft.army:
			from = int(a.territoryId)
	return path if path.is_empty() or int(path[0]) == from else [from] + path

func _submit() -> void:
	if await order(_order(), "horn", "Marcha ordenada."):
		screen.map_view.show_preview([])
		_new_draft()
		tab = "armies"
		refresh()
