extends Control
## Fim da partida: desfecho, placar animado e volta as salas.
const Kit := preload("res://scripts/panels/kit.gd")
const COLUMNS := [["territories", "Territórios"], ["prestige", "Prestígio"], ["wealth", "Riqueza"], ["military", "Militar"], ["diplomacy", "Diplomacia"]]
var screen: Node

func show_outcome(owner_screen: Node, outcome: Dictionary) -> void:
	screen = owner_screen
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var won: bool = (outcome.get("winnerIds", []) as Array).has(Game.me().get("id", ""))
	Sfx.music("victory" if won else "defeat")
	Sfx.play("crowd_cheer" if won else "death")
	var dim := ColorRect.new()
	dim.color = Color("#0B0F18D8")
	add_child(dim)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var center := CenterContainer.new()
	add_child(center)
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var frame: PanelContainer = UI.panel("wood")
	frame.custom_minimum_size = Vector2(680, 0)
	center.add_child(frame)
	var v: VBoxContainer = UI.vbox(8)
	frame.add_child(v)
	var crest: HBoxContainer = UI.hbox(14)
	crest.alignment = BoxContainer.ALIGNMENT_CENTER
	var color := Game.color_of(Game.me().get("color"))
	crest.add_child(Kit.figure("units", "knight", color, Vector2(60, 60), "victory" if won else "death"))
	var words: VBoxContainer = UI.vbox(2)
	var head: Label = UI.label("Vitória!" if won else ("Empate" if outcome.get("type") == "draw" else "Fim da era"), "huge")
	head.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	words.add_child(head)
	var how := Kit.muted(Kit.name_of("victories", outcome.get("type")) if outcome.get("type") not in ["score", "draw"] else "Decidido por pontuação")
	how.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	words.add_child(how)
	crest.add_child(words)
	crest.add_child(Kit.emblem(Game.me(), 48))
	v.add_child(crest)
	var text: Label = UI.paragraph(str(outcome.get("text", "")), "body", UI.COLORS.ivory, 600)
	text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(text)
	var sheet := Kit.card("parchment")
	v.add_child(sheet[0])
	var g := GridContainer.new()
	g.columns = 4 + COLUMNS.size()
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 3)
	sheet[1].add_child(g)
	for h in ["", "", "Reino"] + COLUMNS.map(func(c: Array) -> String: return c[1]) + ["Total"]:
		var l := Kit.text(h, UI.COLORS.ink2)
		if h != "Reino":
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		g.add_child(l)
	var scores: Array = (outcome.get("scores", []) as Array).duplicate()
	scores.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.total) > float(b.total))
	var place := 0
	for s: Dictionary in scores:
		place += 1
		var k := Game.kingdom(s.kingdomId)
		if k.is_empty() and s.kingdomId == Game.me().get("id"):
			k = Game.me()
		if k.is_empty():
			k = {"color": s.color, "emblem": "crown"}
		var cells: Array[Control] = [Kit.bold("%dº" % place, UI.COLORS.ink_gold if place == 1 else UI.COLORS.ink), Kit.emblem(k, 32)]
		var n := Kit.clipped(str(s.name) + ("" if s.alive else " (caído)"), UI.COLORS.ink, s.kingdomId == Game.me().get("id"))
		n.custom_minimum_size.x = 150
		cells.append(n)
		for c in COLUMNS:
			cells.append(_counter(float(s[c[0]]), place, false))
		cells.append(_counter(float(s.total), place, true))
		for c in cells:
			c.modulate.a = 0.0
			g.add_child(c)
			var tw := c.create_tween()
			tw.tween_interval(0.35 + place * 0.28)
			tw.tween_property(c, "modulate:a", 1.0, 0.25)
	var row: HBoxContainer = UI.hbox(10)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_child(Kit.button("Contemplar o mapa", queue_free, "map"))
	row.add_child(Kit.button("Voltar às salas", func() -> void: screen.leave(), "door", "primary"))
	v.add_child(row)
	modulate.a = 0.0
	create_tween().tween_property(self, "modulate:a", 1.0, 0.5)

func _counter(value: float, place: int, strong: bool) -> Label:
	var l := Kit.bold("0", UI.COLORS.ink_red) if strong else Kit.text("0", UI.COLORS.ink)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	l.custom_minimum_size.x = 44
	var tw := l.create_tween()
	tw.tween_interval(0.45 + place * 0.28)
	tw.tween_method(func(x: float) -> void: l.text = Kit.grouped(x), 0.0, value, 0.9).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	return l
