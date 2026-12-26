extends "res://scripts/panels/base.gd"
## Reino: governante, moral, povo, prestigio, artefatos, vassalos, historico e caminhos para a vitoria.
const Chart := preload("res://scripts/panels/chart.gd")
const SERIES := {"gold": ["Ouro", "#8A5A16"], "population": ["População", "#2F6240"], "army": ["Exército", "#8A2B24"], "morale": ["Moral", "#345D83"], "territories": ["Territórios", "#65452F"], "prestige": ["Prestígio", "#7A3F8C"]}
const STATS := {"battlesWon": ["Batalhas vencidas", "sword"], "battlesLost": ["Batalhas perdidas", "wound"], "kills": ["Inimigos abatidos", "skull"], "losses": ["Baixas sofridas", "wound"], "built": ["Obras concluídas", "hammer"], "betrayals": ["Traições", "betrayal"], "dungeonsCleared": ["Masmorras vencidas", "trophy"], "goldEarned": ["Ouro arrecadado", "gold"]}
var shown := {"gold": true, "army": true, "population": true}

func _init() -> void:
	super()
	title = "Reino"
	icon_id = "crown"
	wanted_width = 640

func build() -> void:
	var me := Game.me()
	var cols: HBoxContainer = UI.hbox(8)
	var left: VBoxContainer = UI.vbox(5)
	var right: VBoxContainer = UI.vbox(5)
	left.custom_minimum_size.x = 268
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cols.add_child(left)
	cols.add_child(right)
	_ruler(me, left)
	_people(me, left)
	_morale(me, left)
	_vassals(me, left)
	_victory(right)
	_history(me, right)
	_artifacts(me, right)
	_stats(me, right)
	body.add_child(scroller("main", cols))

func _ruler(me: Dictionary, box: VBoxContainer) -> void:
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(8)
	var p: Dictionary = Art.manifest.portraits
	h.add_child(Kit.portrait(int(p.get("king", 24)) if hash(me.rulerName) % 2 == 0 else int(p.get("queen", 25))))
	var v: VBoxContainer = UI.vbox(2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n: Label = UI.label(str(me.name), "title")
	n.clip_text = true
	n.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	v.add_child(n)
	v.add_child(Kit.muted("Sob o governo de " + str(me.rulerName)))
	var line: HBoxContainer = UI.hbox(8)
	line.add_child(Kit.chip("prestige", Kit.grouped(me.prestige), "Prestígio: obras, conquistas e feitos"))
	line.add_child(Kit.chip("reputation", str(roundi(float(me.reputation))), "Reputação: cai quando você quebra tratados"))
	line.add_child(Kit.chip("territory", "%d/%d" % [int(me.territoryCount), int(me.territoryLimit)], "Territórios controlados e limite administrativo. Acima do limite a moral cai."))
	v.add_child(line)
	h.add_child(v)
	h.add_child(Kit.emblem(me, 36))
	made[1].add_child(h)
	if me.overlordId != null:
		made[1].add_child(Kit.para("Vassalo de %s: paga %d%% da renda em tributo." % [Game.kingdom(me.overlordId).get("name", "?"), int(me.tributePercent)], UI.COLORS.gold))
	made[1].add_child(Kit.button("Visitar a capital", func() -> void: screen.open_city(int(me.capitalId)), "home", "primary"))
	box.add_child(made[0])

func _people(me: Dictionary, box: VBoxContainer) -> void:
	box.add_child(Kit.section("Povo", "population"))
	var made := Kit.card()
	var line: HBoxContainer = UI.hbox(5)
	line.add_child(Kit.clipped("População", UI.COLORS.text2))
	line.add_child(UI.bar(float(me.population), maxf(1.0, float(me.populationCap)), UI.COLORS.green, Vector2(70, 8)))
	line.add_child(Kit.bold("%s/%s" % [Kit.short(me.population), Kit.short(me.populationCap)]))
	UI.tip(line, "Capacidade sobe com moradias, castelo e fazendas.")
	made[1].add_child(line)
	made[1].add_child(Kit.kv("Crescimento por rodada", Kit.signed(me.populationGrowth), Kit.tone_color(float(me.populationGrowth))))
	made[1].add_child(Kit.kv("Desemprego", _pct(me.unemployment), UI.COLORS.ivory, "Povo sem trabalho não produz. Erga fazendas, minas e oficinas."))
	made[1].add_child(Kit.kv("Segurança", str(roundi(float(me.security))), UI.COLORS.ivory, "Reduz crimes, espionagem e revoltas."))
	made[1].add_child(Kit.kv("Exército total", Kit.grouped(me.armySize)))
	box.add_child(made[0])

func _pct(v: Variant) -> String:
	var n := float(v)
	return "%d%%" % roundi(n * 100.0 if n <= 1.0 else n)

func _morale(me: Dictionary, box: VBoxContainer) -> void:
	box.add_child(Kit.section("Moral", "morale"))
	var made := Kit.card()
	var m := float(me.morale)
	var line: HBoxContainer = UI.hbox(5)
	line.add_child(Kit.clipped(str(me.moraleLabel).capitalize() if str(me.moraleLabel) == str(me.moraleLabel).to_lower() else str(me.moraleLabel), UI.COLORS.ivory, true))
	line.add_child(UI.bar(m, 100.0, UI.COLORS.green if m >= 60 else (UI.COLORS.gold if m >= 35 else UI.COLORS.red), Vector2(100, 9)))
	line.add_child(Kit.bold(str(roundi(m))))
	made[1].add_child(line)
	for f in me.moraleFactors:
		made[1].add_child(Kit.kv(str(f.label), Kit.signed(f.amount), Kit.tone_color(float(f.amount))))
	box.add_child(made[0])

func _vassals(me: Dictionary, box: VBoxContainer) -> void:
	if (me.vassals as Array).is_empty():
		return
	box.add_child(Kit.section("Vassalos", "vassal"))
	for id in me.vassals:
		var k := Game.kingdom(id)
		var h: HBoxContainer = UI.hbox(5)
		h.add_child(Kit.emblem(k, 20))
		h.add_child(Kit.clipped(str(k.get("name", id))))
		box.add_child(h)

func _victory(box: VBoxContainer) -> void:
	box.add_child(Kit.section("Caminhos para a vitória", "trophy"))
	var made := Kit.card()
	for v in Game.view.victory:
		var line: HBoxContainer = UI.hbox(5)
		line.add_child(Kit.clipped(str(v.name), UI.COLORS.ivory, true))
		var goal := maxf(float(v.goal), 0.001)
		line.add_child(UI.bar(float(v.progress), goal, UI.COLORS.gold, Vector2(84, 8)))
		var count := Kit.text("%s/%s" % [Kit.short(v.progress), Kit.short(v.goal)])
		count.custom_minimum_size.x = 54
		count.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		line.add_child(count)
		var leader := ""
		if v.leader != null:
			leader = "\nNa frente: " + (str(Game.me().name) if v.leader == Game.me().id else str(Game.kingdom(v.leader).get("name", v.leader)))
		UI.tip(line, str(v.text) + leader)
		made[1].add_child(line)
	if (Game.view.victory as Array).is_empty():
		made[1].add_child(Kit.muted("Vence quem tiver mais pontos no fim."))
	box.add_child(made[0])

func _history(me: Dictionary, box: VBoxContainer) -> void:
	box.add_child(Kit.section("Crônica do reino", "scroll"))
	var p: PanelContainer = UI.panel("parchment")
	var v: VBoxContainer = UI.vbox(3)
	p.add_child(v)
	var chart := Chart.new()
	var history: Array = me.history
	for id in SERIES:
		if shown.get(id, false):
			chart.series.append({"name": SERIES[id][0], "color": Color(SERIES[id][1]), "values": history.map(func(e: Dictionary) -> float: return float(e.get(id, 0)))})
	chart.rounds = history.map(func(e: Dictionary) -> int: return int(e.round))
	v.add_child(chart)
	var keys := HFlowContainer.new()
	for id in SERIES:
		var b := CheckBox.new()
		b.text = SERIES[id][0]
		b.button_pressed = shown.get(id, false)
		var c := Color(SERIES[id][1])
		for n in ["font_color", "font_pressed_color", "font_hover_color", "font_hover_pressed_color", "font_focus_color"]:
			b.add_theme_color_override(n, c)
		b.toggled.connect(func(on: bool) -> void:
			shown[id] = on
			refresh())
		keys.add_child(b)
	v.add_child(keys)
	UI.tip(chart, "Cada linha usa a própria escala, do zero ao maior valor.")
	box.add_child(p)

func _artifacts(me: Dictionary, box: VBoxContainer) -> void:
	box.add_child(Kit.section("Artefatos", "trophy"))
	if (me.artifacts as Array).is_empty():
		box.add_child(Kit.para("Nenhum artefato. Masmorras guardam relíquias.", UI.COLORS.text2))
		return
	for a in me.artifacts:
		var info := Game.info("artifacts", a.id)
		var h: HBoxContainer = UI.hbox(5)
		h.add_child(Kit.icon(str(a.id), 16, "", "trophy"))
		var v: VBoxContainer = UI.vbox(0)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.add_child(Kit.bold(str(info.name) + ("" if a.roundsLeft == null else " (%s)" % Kit.rounds(a.roundsLeft)), UI.COLORS.gold))
		v.add_child(Kit.para(str(info.desc), UI.COLORS.text2))
		h.add_child(v)
		box.add_child(h)

func _stats(me: Dictionary, box: VBoxContainer) -> void:
	box.add_child(Kit.section("Feitos", "prestige"))
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 12)
	g.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for id in STATS:
		if me.stats.has(id):
			g.add_child(Kit.kv(STATS[id][0], Kit.grouped(me.stats[id]), UI.COLORS.ivory, "", STATS[id][1]))
	box.add_child(g)
