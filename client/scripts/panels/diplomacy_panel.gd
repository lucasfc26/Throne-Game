extends "res://scripts/panels/base.gd"
## Salao diplomatico: reinos conhecidos, propostas, tratados em vigor, prisioneiros e a redacao de acordos.
var kingdom_id := ""
var tab := "talk"
var treaty := "peace"
var terms := {}
var message := ""

func _init() -> void:
	super()
	title = "Diplomacia"
	icon_id = "diplomacy"
	wanted_width = 700

func opened() -> void:
	Sfx.music("diplomacy")
	kingdom_id = str(args.get("kingdom", ""))
	tab = str(args.get("tab", tab))
	_reset_terms()

func closing() -> void:
	Sfx.music("kingdom")

func _reset_terms() -> void:
	terms = {"duration": 0 if treaty in ["peace", "alliance", "vassalage"] else 5, "give": {}, "receive": {}, "sharedVision": true, "proposerIsVassal": false, "tributePercent": 20}

func _others() -> Array:
	return Game.view.kingdoms.filter(func(k: Dictionary) -> bool: return k.id != Game.me().id)

func header_extra(row: HBoxContainer) -> void:
	row.add_child(Kit.chip("influence", Kit.grouped(Game.me().available.influence), "Influência disponível"))
	row.add_child(Kit.chip("reputation", str(roundi(float(Game.me().reputation))), "Sua reputação: promessas quebradas pesam em toda negociação"))

func build() -> void:
	var cols: HBoxContainer = UI.hbox(8)
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var list: VBoxContainer = UI.vbox(3)
	var others := _others()
	if Game.kingdom(kingdom_id).is_empty() or kingdom_id == str(Game.me().id):
		kingdom_id = ""
		for k in others:
			if k.met and k.alive:
				kingdom_id = k.id
				break
	for k: Dictionary in others:
		list.add_child(_kingdom_button(k))
	var left := scroller("list", list)
	left.custom_minimum_size.x = 196
	left.size_flags_horizontal = Control.SIZE_FILL
	cols.add_child(left)
	var right: VBoxContainer = UI.vbox(5)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var incoming: Array = Game.view.proposals.filter(func(p: Dictionary) -> bool: return p.to == Game.me().id)
	var prisoners: Array = Game.view.prisoners
	right.add_child(Kit.tabs([["talk", "Reino"], ["proposals", "Propostas (%d)" % (Game.view.proposals as Array).size()], ["treaties", "Tratados (%d)" % (Game.view.treaties as Array).size()], ["prisoners", "Prisioneiros (%d)" % prisoners.size()]], tab, func(id: String) -> void:
		reset_scroll("main")
		tab = id
		refresh()))
	var box: VBoxContainer = UI.vbox(5)
	match tab:
		"proposals": _proposals(box, incoming)
		"treaties": _treaties(box)
		"prisoners": _prisoners(box)
		_: _kingdom(box)
	right.add_child(scroller("main", box))
	cols.add_child(right)
	body.add_child(cols)

func _kingdom_button(k: Dictionary) -> Control:
	var b := Button.new()
	UI.wire(b)
	b.theme_type_variation = "SlotButton"
	b.custom_minimum_size = Vector2(184, 38)
	if k.id == kingdom_id:
		b.add_theme_stylebox_override("normal", UI.theme.get_stylebox("pressed", "SlotButton"))
	b.disabled = not k.met
	b.pressed.connect(func() -> void:
		reset_scroll("main")
		kingdom_id = k.id
		tab = "talk"
		refresh())
	var h: HBoxContainer = UI.hbox(6)
	h.set_anchors_preset(Control.PRESET_FULL_RECT)
	h.offset_left = 5
	h.offset_right = -5
	h.add_child(Kit.emblem(k, 24))
	var v: VBoxContainer = UI.vbox(0)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var known := str(k.name) if k.met else "Reino desconhecido"
	v.add_child(Kit.clipped(known, Game.color_of(k.color).lightened(0.35) if k.alive else UI.COLORS.text2, true))
	var state: String = Kit.RELATION.get(k.relation, "") if k.met else "Ainda não encontrado"
	if not k.alive:
		state = "Reino caído"
	v.add_child(Kit.clipped(state, UI.COLORS[Kit.RELATION_COLOR.get(k.relation, "text2")] if k.alive and k.met else UI.COLORS.text2))
	h.add_child(v)
	if k.met and k.alive:
		h.add_child(Kit.icon(Kit.RELATION_ICON.get(k.relation, "diplomacy")))
	for n in [h, v] + v.get_children() + h.get_children():
		(n as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(h)
	return b

func _kingdom(box: VBoxContainer) -> void:
	var k := Game.kingdom(kingdom_id)
	if k.is_empty():
		box.add_child(Kit.para("Você ainda não encontrou outro reino. Explore além das suas fronteiras para abrir negociações.", UI.COLORS.text2))
		return
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(8)
	h.add_child(Kit.emblem(k, 40))
	var v: VBoxContainer = UI.vbox(1)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n: Label = UI.label(str(k.name), "title")
	n.clip_text = true
	v.add_child(n)
	var status := "%s, %s" % [k.rulerName, "comandado por IA" if k.isBot else ("em linha" if k.get("online", false) else "ausente")]
	v.add_child(Kit.muted(status))
	h.add_child(v)
	if not k.isBot and k.alive:
		h.add_child(Kit.button("Conversar", func() -> void: screen.open_chat(str(k.id)), "chat"))
	made[1].add_child(h)
	var facts := HFlowContainer.new()
	facts.add_theme_constant_override("h_separation", 12)
	facts.add_child(Kit.chip(Kit.RELATION_ICON.get(k.relation, "diplomacy"), Kit.RELATION.get(k.relation, ""), "Relação atual", UI.COLORS[Kit.RELATION_COLOR.get(k.relation, "text2")]))
	facts.add_child(Kit.chip("reputation", str(roundi(float(k.reputation))), "Reputação"))
	facts.add_child(Kit.chip("prestige", Kit.grouped(k.prestige), "Prestígio"))
	facts.add_child(Kit.chip("territory", str(int(k.territoryCount)) if k.territoryCount != null else "?", "Territórios"))
	facts.add_child(Kit.chip("sword", Kit.MILITARY.get(k.militaryHint, str(k.militaryHint)), "Força militar aparente"))
	made[1].add_child(facts)
	if k.overlordId != null:
		made[1].add_child(Kit.para("Vassalo de %s." % (Game.me().name if k.overlordId == Game.me().id else Game.kingdom(k.overlordId).get("name", "?")), UI.COLORS.gold))
	box.add_child(made[0])
	if not k.alive:
		return
	_composer(box, k)
	if k.relation != "war":
		var row: HBoxContainer = UI.hbox(6)
		var war: Button = Kit.button("Declarar guerra", func() -> void:
			var bound: bool = k.relation in ["peace", "non_aggression", "alliance", "vassal", "overlord"]
			UI.confirm("Declarar guerra", "Declarar guerra a %s?%s" % [k.name, " Há um acordo em vigor: isso é traição. Sua reputação cai e os outros reinos vão lembrar." if bound else " Seus exércitos poderão atacar as terras deles, e eles as suas."], func() -> void:
				diplomacy({"type": "declare_war", "kingdomId": k.id}, "war" if not bound else "betrayal", "Guerra declarada a %s." % k.name), true), "war", "danger")
		row.add_child(war)
		box.add_child(row)

func _composer(box: VBoxContainer, k: Dictionary) -> void:
	box.add_child(Kit.section("Propor acordo", "treaty"))
	var made := Kit.card("parchment")
	var v: VBoxContainer = made[1]
	var options := []
	for t in Game.catalog.get("treaties", []):
		if t.id == "peace" and k.relation != "war":
			continue
		if t.id == "prisoner_ransom" and _ransom_options(k).is_empty():
			continue
		options.append([t.id, t.name, t.desc])
	if not options.any(func(o: Array) -> bool: return o[0] == treaty):
		treaty = options[0][0]
		_reset_terms()
	v.add_child(Kit.option(options, treaty, func(id: String) -> void:
		treaty = id
		_reset_terms()
		refresh()))
	v.add_child(UI.paragraph(str(Game.info("treaties", treaty).get("desc", "")), "body", UI.COLORS.ink2))
	if treaty in ["non_aggression", "trade", "military_support", "alliance", "peace"]:
		var row: HBoxContainer = UI.hbox(5)
		var value := Kit.bold(_duration_text())
		value.custom_minimum_size.x = 74
		row.add_child(Kit.text("Prazo"))
		row.add_child(Kit.slider(0 if treaty in ["peace", "alliance"] else 1, 20, float(terms.duration), func(x: float) -> void:
			terms.duration = int(x)
			value.text = _duration_text()))
		row.add_child(value)
		v.add_child(row)
	if treaty == "alliance":
		var c := CheckBox.new()
		c.text = "Compartilhar visão do mapa"
		c.button_pressed = terms.sharedVision
		c.toggled.connect(func(on: bool) -> void: terms.sharedVision = on)
		v.add_child(c)
	if treaty == "vassalage":
		v.add_child(Kit.tabs([["no", "%s me serve" % k.name], ["yes", "Eu sirvo a %s" % k.name]], "yes" if terms.proposerIsVassal else "no", func(id: String) -> void:
			terms.proposerIsVassal = id == "yes"
			refresh()))
		var row: HBoxContainer = UI.hbox(5)
		var value := Kit.bold("%d%%" % int(terms.tributePercent))
		value.custom_minimum_size.x = 34
		row.add_child(Kit.text("Tributo"))
		row.add_child(Kit.slider(5, 50, float(terms.tributePercent), func(x: float) -> void:
			terms.tributePercent = int(x)
			value.text = "%d%%" % int(x)))
		row.add_child(value)
		v.add_child(row)
	if treaty == "military_support":
		var targets := []
		for o in _others():
			if o.id != k.id and o.met and o.alive:
				targets.append([o.id, "Contra " + str(o.name)])
		if targets.is_empty():
			v.add_child(UI.paragraph("Nenhum alvo comum conhecido.", "body", UI.COLORS.ink_red))
		else:
			if not targets.any(func(t: Array) -> bool: return t[0] == terms.get("againstKingdomId")):
				terms["againstKingdomId"] = targets[0][0]
			v.add_child(Kit.option(targets, str(terms.againstKingdomId), func(id: String) -> void: terms["againstKingdomId"] = id))
	if treaty == "territory_cession":
		var lands := []
		for t in Game.view.territories:
			if t.has("own") and t.capitalOf == null:
				lands.append([str(int(t.id)), "Ceder " + str(t.name)])
		if lands.is_empty():
			v.add_child(UI.paragraph("Você não tem território para ceder além da capital.", "body", UI.COLORS.ink_red))
		else:
			if not terms.has("territoryId"):
				terms["territoryId"] = int(lands[0][0])
			v.add_child(Kit.option(lands, str(int(terms.territoryId)), func(id: String) -> void: terms["territoryId"] = int(id)))
	if treaty == "prisoner_ransom":
		var held := _ransom_options(k)
		if not terms.has("prisonerId"):
			terms["prisonerId"] = held[0][0]
		v.add_child(Kit.option(held, str(terms.prisonerId), func(id: String) -> void: terms["prisonerId"] = id))
	if treaty != "vassalage":
		var per := " por rodada" if treaty == "trade" else ""
		v.add_child(_resource_terms("Você entrega" + per, "give", true))
		v.add_child(_resource_terms("Você recebe" + per, "receive", false))
	var input := LineEdit.new()
	input.placeholder_text = "Mensagem ao soberano (opcional)"
	input.max_length = 280
	input.text = message
	input.text_changed.connect(func(s: String) -> void: message = s)
	v.add_child(input)
	v.add_child(Kit.button("Enviar proposta", func() -> void: _propose(k), "scroll", "primary"))
	box.add_child(made[0])

func _duration_text() -> String:
	return "Permanente" if int(terms.duration) == 0 else Kit.rounds(terms.duration)

func _ransom_options(k: Dictionary) -> Array:
	var out := []
	for p in Game.view.prisoners:
		if (p.heldBy == Game.me().id and p.ownerId == k.id) or (p.heldBy == k.id and p.ownerId == Game.me().id):
			out.append([p.id, "%s, %s" % [p.name, "em suas masmorras" if p.heldBy == Game.me().id else "cativo deles"]])
	return out

func _resource_terms(label_text: String, key: String, limited: bool) -> Control:
	var row: HBoxContainer = UI.hbox(4)
	var l := Kit.text(label_text)
	l.custom_minimum_size.x = 128
	row.add_child(l)
	var bag: Dictionary = terms[key]
	var current := str(bag.keys()[0]) if not bag.is_empty() else "gold"
	var state := {"id": current, "n": int(bag.get(current, 0))}
	var icon := Kit.icon(current)
	var spin := SpinBox.new()
	spin.custom_minimum_size = Vector2(72, 22)
	spin.max_value = float(Game.me().available.get(current, 0)) if limited else 100000.0
	spin.step = 5
	spin.value = state.n
	var store := func() -> void:
		terms[key] = {state.id: state.n} if state.n > 0 else {}
	var items := []
	for id in Kit.RES:
		items.append([id, Kit.name_of("resources", id)])
	row.add_child(icon)
	row.add_child(Kit.option(items, current, func(id: String) -> void:
		state.id = id
		icon.texture = Art.icon(id)
		if limited:
			spin.max_value = float(Game.me().available.get(id, 0))
		store.call(), 90))
	spin.value_changed.connect(func(x: float) -> void:
		state.n = int(x)
		store.call())
	row.add_child(spin)
	return row

func _propose(k: Dictionary) -> void:
	var t := terms.duplicate(true)
	if treaty != "vassalage":
		t.erase("tributePercent")
		t.erase("proposerIsVassal")
	if treaty != "alliance":
		t.erase("sharedVision")
	if await diplomacy({"type": "propose", "to": k.id, "treaty": treaty, "terms": t, "message": message}, "page", "Proposta enviada a %s." % k.name):
		message = ""
		_reset_terms()
		refresh()

static func terms_text(kind: String, t: Dictionary, from_me: bool) -> Array[String]:
	var out: Array[String] = []
	var bag := func(d: Variant) -> String:
		var bits: Array[String] = []
		if d is Dictionary:
			for id in d:
				if d[id] != null and int(d[id]) > 0:
					bits.append("%s %s" % [Kit.grouped(d[id]), Kit.name_of("resources", id).to_lower()])
		return ", ".join(bits)
	var per := " por rodada" if kind == "trade" else ""
	var gives: String = bag.call(t.get("give"))
	var takes: String = bag.call(t.get("receive"))
	if gives != "":
		out.append(("Você entrega " if from_me else "Você recebe ") + gives + per + ".")
	if takes != "":
		out.append(("Você recebe " if from_me else "Você entrega ") + takes + per + ".")
	if kind == "vassalage":
		var me_vassal: bool = bool(t.get("proposerIsVassal", false)) == from_me
		out.append("%s de tributo, %s." % ["%d%%" % int(t.get("tributePercent", 20)), "pago por você" if me_vassal else "pago a você"])
	if t.get("againstKingdomId") != null:
		out.append("Alvo comum: %s." % Game.kingdom(t.againstKingdomId).get("name", "?"))
	if t.get("territoryId") != null:
		out.append("Território: %s." % Game.territory(int(t.territoryId)).get("name", "?"))
	if kind == "alliance" and t.get("sharedVision", true):
		out.append("Com visão compartilhada.")
	if int(t.get("duration", 0)) > 0:
		out.append("Prazo: %s." % Kit.rounds(t.duration))
	elif kind in ["peace", "alliance", "vassalage"]:
		out.append("Permanente.")
	return out

func _proposals(box: VBoxContainer, incoming: Array) -> void:
	box.add_child(Kit.section("Recebidas", "scroll"))
	if incoming.is_empty():
		box.add_child(Kit.muted("Nenhum mensageiro à espera."))
	for p in incoming:
		var made := _proposal_card(p, p.from, false)
		var row: HBoxContainer = UI.hbox(6)
		row.add_child(Kit.button("Aceitar", func() -> void: diplomacy({"type": "respond", "proposalId": p.id, "accept": true}, "treaty", "Acordo selado."), "check", "primary"))
		row.add_child(Kit.button("Recusar", func() -> void: diplomacy({"type": "respond", "proposalId": p.id, "accept": false}, "page", "Proposta recusada."), "cross", "danger"))
		made[1].add_child(row)
		box.add_child(made[0])
	box.add_child(Kit.section("Enviadas", "scroll"))
	var sent: Array = Game.view.proposals.filter(func(p: Dictionary) -> bool: return p.from == Game.me().id)
	if sent.is_empty():
		box.add_child(Kit.muted("Nenhuma proposta aguardando resposta."))
	for p in sent:
		var made := _proposal_card(p, p.to, true)
		made[1].add_child(Kit.button("Retirar proposta", func() -> void: diplomacy({"type": "withdraw", "proposalId": p.id}, "page", "Proposta retirada."), "cross"))
		box.add_child(made[0])

func _proposal_card(p: Dictionary, other: String, from_me: bool) -> Array:
	var k := Game.kingdom(other)
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(6)
	h.add_child(Kit.emblem(k, 24))
	var v: VBoxContainer = UI.vbox(0)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_child(Kit.bold(Kit.name_of("treaties", p.treaty), UI.COLORS.title))
	v.add_child(Kit.clipped("%s, rodada %d" % [k.get("name", "?"), int(p.round)], UI.COLORS.text2))
	h.add_child(v)
	made[1].add_child(h)
	for line in terms_text(p.treaty, p.terms, from_me):
		made[1].add_child(Kit.para(line))
	if str(p.message) != "":
		made[1].add_child(Kit.para("\"%s\"" % p.message, UI.COLORS.gold))
	return made

func _treaties(box: VBoxContainer) -> void:
	if (Game.view.treaties as Array).is_empty():
		box.add_child(Kit.para("Nenhum tratado em vigor. Um bom vizinho vale mais que uma muralha.", UI.COLORS.text2))
	for t: Dictionary in Game.view.treaties:
		var mine: bool = t.a == Game.me().id
		var other := Game.kingdom(t.b if mine else t.a)
		if t.a != Game.me().id and t.b != Game.me().id:
			var seen := Kit.card()
			seen[1].add_child(Kit.para("%s entre %s e %s" % [Kit.name_of("treaties", t.type), Game.kingdom(t.a).get("name", "?"), Game.kingdom(t.b).get("name", "?")], UI.COLORS.text2))
			box.add_child(seen[0])
			continue
		var made := Kit.card()
		var h: HBoxContainer = UI.hbox(6)
		h.add_child(Kit.emblem(other, 24))
		var v: VBoxContainer = UI.vbox(0)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.add_child(Kit.bold(Kit.name_of("treaties", t.type), UI.COLORS.title))
		v.add_child(Kit.clipped("com %s, %s" % [other.get("name", "?"), "permanente" if t.roundsLeft == null else "termina em " + Kit.rounds(t.roundsLeft)], UI.COLORS.text2))
		h.add_child(v)
		var name_text := Kit.name_of("treaties", t.type)
		h.add_child(Kit.button("Romper", func() -> void:
			UI.confirm("Romper tratado", "Romper %s com %s é traição. Sua reputação despenca, a moral do povo cai e todos os reinos ficam sabendo. Continuar?" % [name_text.to_lower(), other.get("name", "?")], func() -> void:
				diplomacy({"type": "break_treaty", "treatyId": t.id}, "betrayal", "Tratado rompido."), true), "betrayal", "danger"))
		made[1].add_child(h)
		for line in terms_text(t.type, t.terms, mine):
			made[1].add_child(Kit.para(line))
		box.add_child(made[0])

func _prisoners(box: VBoxContainer) -> void:
	if (Game.view.prisoners as Array).is_empty():
		box.add_child(Kit.para("Ninguém nas masmorras, e nenhum dos seus em cativeiro.", UI.COLORS.text2))
	for p: Dictionary in Game.view.prisoners:
		var held: bool = p.heldBy == Game.me().id
		var other := Game.kingdom(p.ownerId if held else p.heldBy)
		var made := Kit.card()
		var h: HBoxContainer = UI.hbox(6)
		var g := Game.general(p.generalId)
		h.add_child(Kit.portrait(int(g.portrait), 32) if not g.is_empty() else Kit.portrait(int(Art.manifest.portraits.get("spy", 30)), 32))
		var v: VBoxContainer = UI.vbox(0)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.add_child(Kit.bold(str(p.name), UI.COLORS.title))
		v.add_child(Kit.para("%s de %s, %s desde a rodada %d" % ["General" if p.kind == "general" else "Espião", other.get("name", "?") if held else "seu reino", "preso aqui" if held else "cativo de " + str(other.get("name", "?")), int(p.round)], UI.COLORS.text2))
		h.add_child(v)
		made[1].add_child(h)
		var row: HBoxContainer = UI.hbox(6)
		row.add_child(Kit.button("Negociar resgate", func() -> void:
			kingdom_id = other.id
			treaty = "prisoner_ransom"
			_reset_terms()
			terms["prisonerId"] = p.id
			tab = "talk"
			refresh(), "trade"))
		if held:
			row.add_child(Kit.button("Libertar", func() -> void: diplomacy({"type": "prisoner", "prisonerId": p.id, "action": "release"}, "treaty", "%s foi libertado." % p.name), "peace"))
			row.add_child(Kit.button("Executar", func() -> void:
				UI.confirm("Executar prisioneiro", "Executar %s mancha sua reputação e enfurece %s. Continuar?" % [p.name, other.get("name", "?")], func() -> void:
					diplomacy({"type": "prisoner", "prisonerId": p.id, "action": "execute"}, "death", "%s foi executado." % p.name), true), "skull", "danger"))
		made[1].add_child(row)
		box.add_child(made[0])
