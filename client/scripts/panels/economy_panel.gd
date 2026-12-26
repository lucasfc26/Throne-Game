extends "res://scripts/panels/base.gd"
## Economia: previsao detalhada por origem, impostos e cambio no mercado.
var rate := -1
var give := "wood"
var get_id := "gold"
var amount := 50
var picked := ""

func _init() -> void:
	super()
	title = "Economia"
	icon_id = "economy"
	wanted_width = 640

func opened() -> void:
	picked = str(args.get("resource", ""))

func build() -> void:
	var cols: HBoxContainer = UI.hbox(8)
	var left: VBoxContainer = UI.vbox(5)
	left.custom_minimum_size.x = 344
	var right: VBoxContainer = UI.vbox(5)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cols.add_child(left)
	cols.add_child(right)
	_forecast(left)
	_tax(right)
	_exchange(right)
	body.add_child(scroller("main", cols))

func _forecast(box: VBoxContainer) -> void:
	var me := Game.me()
	box.add_child(Kit.section("Tesouro e previsão", "storage"))
	var g := GridContainer.new()
	g.columns = 5
	g.add_theme_constant_override("h_separation", 8)
	g.add_theme_constant_override("v_separation", 3)
	for head in ["Recurso", "Estoque", "Livre", "Depósito", "Próxima"]:
		var l := Kit.muted(head)
		if head != "Recurso":
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		else:
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(l)
	for id in Kit.RES:
		var b: Button = Kit.button(Kit.name_of("resources", id), func() -> void:
			picked = "" if picked == id else id
			refresh(), id, "flat")
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		UI.tip(b, str(Game.info("resources", id).get("desc", "")) + "\nClique para filtrar as origens.")
		if picked == id:
			b.add_theme_color_override("font_color", UI.COLORS.gold)
		g.add_child(b)
		var full := float(me.resources[id]) >= float(me.storage[id]) and float(me.storage[id]) > 0
		for pair in [[Kit.grouped(me.resources[id]), UI.COLORS.ivory], [Kit.grouped(me.available[id]), UI.COLORS.ivory if float(me.available[id]) > 0 else UI.COLORS.bad_text], [Kit.grouped(me.storage[id]) if float(me.storage[id]) < 9.0e8 else "livre", UI.COLORS.gold if full else UI.COLORS.text2], [Kit.signed(me.forecast[id]), Kit.tone_color(float(me.forecast[id]))]]:
			var l := Kit.bold(pair[0], pair[1])
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			g.add_child(l)
	var card := Kit.card()
	card[1].add_child(g)
	box.add_child(card[0])
	box.add_child(Kit.section("De onde vem e para onde vai" if picked == "" else "Origens: " + Kit.name_of("resources", picked), "scroll"))
	var grouped_rows := {}
	for b in me.breakdown:
		if picked != "" and b.resource != picked:
			continue
		if not grouped_rows.has(b.label):
			grouped_rows[b.label] = {}
		grouped_rows[b.label][b.resource] = float(grouped_rows[b.label].get(b.resource, 0)) + float(b.amount)
	for label_text in grouped_rows:
		var h: HBoxContainer = UI.hbox(6)
		var l := Kit.clipped(str(label_text))
		l.size_flags_stretch_ratio = 0.9
		h.add_child(l)
		var flow := Kit.resources_flow(grouped_rows[label_text], true)
		flow.alignment = FlowContainer.ALIGNMENT_END
		h.add_child(flow)
		box.add_child(h)
	if grouped_rows.is_empty():
		box.add_child(Kit.muted("Nenhum movimento previsto."))

func _tax(box: VBoxContainer) -> void:
	var me := Game.me()
	if rate < 0:
		rate = int(me.taxRate)
	box.add_child(Kit.section("Impostos", "tax"))
	var made := Kit.card()
	var line: HBoxContainer = UI.hbox(6)
	var value := Kit.bold("%d%%" % rate, UI.COLORS.gold)
	value.custom_minimum_size.x = 30
	value.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var note := Kit.para(_tax_text(rate), UI.COLORS.text2)
	note.custom_minimum_size.y = 40
	var send: Button = Kit.button("Decretar", func() -> void: order({"type": "tax", "rate": rate}, "coins", "Novo imposto decretado: %d%%." % rate), "", "primary")
	send.disabled = rate == int(me.taxRate)
	line.add_child(Kit.slider(0, 50, rate, func(x: float) -> void:
		rate = int(x)
		value.text = "%d%%" % rate
		note.text = _tax_text(rate)
		send.disabled = rate == int(me.taxRate)))
	line.add_child(value)
	made[1].add_child(line)
	made[1].add_child(note)
	var row: HBoxContainer = UI.hbox(6)
	var now := Kit.muted("Em vigor: %d%%" % int(me.taxRate))
	now.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(now)
	row.add_child(send)
	made[1].add_child(row)
	box.add_child(made[0])

func _tax_text(r: int) -> String:
	if r <= 5:
		return "Quase nada entra nos cofres, mas o povo celebra e a cidade cresce."
	if r <= 15:
		return "Carga leve: o povo aceita bem e a moral se mantém."
	if r <= 25:
		return "Carga comum: boa renda, com algum resmungo nas tavernas."
	if r <= 35:
		return "Carga pesada: mais ouro agora, moral em queda e inquietação crescente."
	return "Extorsão: cofres cheios por pouco tempo. Espere protestos e rebeliões."

func _exchange(box: VBoxContainer) -> void:
	var me := Game.me()
	var ex: Dictionary = me.exchangeRates
	box.add_child(Kit.section("Câmbio no mercado", "trade"))
	var made := Kit.card()
	box.add_child(made[0])
	if not ex.available:
		made[1].add_child(Kit.reason(str(ex.reason)))
		return
	var items := []
	for id in Kit.RES:
		items.append([id, Kit.name_of("resources", id)])
	var pick: HBoxContainer = UI.hbox(4)
	pick.add_child(Kit.icon(give))
	pick.add_child(Kit.option(items, give, func(id: String) -> void:
		give = id
		if get_id == id:
			get_id = "gold" if id != "gold" else "food"
		refresh(), 70))
	pick.add_child(Kit.icon("arrow_right"))
	pick.add_child(Kit.icon(get_id))
	pick.add_child(Kit.option(items.filter(func(i: Array) -> bool: return i[0] != give), get_id, func(id: String) -> void:
		get_id = id
		refresh(), 70))
	made[1].add_child(pick)
	var unit_rate := float((ex.rates.get(give, {}) as Dictionary).get(get_id, 0))
	var have := int(me.available.get(give, 0))
	amount = clampi(amount, mini(1, have), maxi(1, have))
	var text := Kit.clipped("", UI.COLORS.ivory, true)
	var button: Button = Kit.button("Trocar", func() -> void: order({"type": "exchange", "give": give, "get": get_id, "amount": amount}, "coins", "Troca acertada com os mercadores."), "trade", "primary")
	button.disabled = have < 1 or unit_rate <= 0
	var update := func() -> void:
		text.text = "%s %s por %s %s" % [Kit.grouped(amount), Kit.name_of("resources", give).to_lower().get_slice(" ", 0), Kit.grouped(floorf(amount * unit_rate)), Kit.name_of("resources", get_id).to_lower().get_slice(" ", 0)]
	made[1].add_child(Kit.slider(1, maxi(1, have), amount, func(x: float) -> void:
		amount = int(x)
		update.call()))
	update.call()
	var row: HBoxContainer = UI.hbox(5)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(text)
	row.add_child(button)
	made[1].add_child(row)
	made[1].add_child(Kit.muted("Cotação: 1 vale %s" % Kit.decimal(unit_rate, 2)))
