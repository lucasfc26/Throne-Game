extends "res://scripts/panels/base.gd"
## Exploracao: masmorras conhecidas, chances, tamanho do grupo, cautela e artefatos ja conquistados.
const CAUTION := [["careful", "Cautelosa", "Recua cedo: menos perdas, menos tesouro."], ["normal", "Normal", "Equilíbrio entre risco e saque."], ["greedy", "Gananciosa", "Vasculha tudo: mais tesouro e mais mortes."]]
var dungeon_id := ""
var party := 10
var caution := "normal"

func _init() -> void:
	super()
	title = "Exploração"
	icon_id = "exploration"
	wanted_width = 600

func opened() -> void:
	dungeon_id = str(args.get("dungeon", ""))

func build() -> void:
	var list: Array = (Game.view.dungeons as Array).duplicate()
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return not a.cleared and b.cleared)
	var cols: HBoxContainer = UI.hbox(8)
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var left: VBoxContainer = UI.vbox(3)
	if not list.any(func(d: Dictionary) -> bool: return d.id == dungeon_id):
		dungeon_id = str(list[0].id) if not list.is_empty() else ""
	for d: Dictionary in list:
		left.add_child(_button(d))
	if list.is_empty():
		left.add_child(Kit.para("Nenhuma masmorra descoberta. Exércitos e torres de vigia revelam entradas ocultas.", UI.COLORS.text2))
	left.add_child(Kit.section("Artefatos", "trophy"))
	if (Game.me().artifacts as Array).is_empty():
		left.add_child(Kit.para("Nenhum artefato ainda.", UI.COLORS.text2))
	for a in Game.me().artifacts:
		var info := Game.info("artifacts", a.id)
		var c := Kit.chip(Kit.ic(str(a.id), "trophy"), str(info.name), str(info.desc), UI.COLORS.gold)
		left.add_child(c)
	var ls := scroller("list", left)
	ls.custom_minimum_size.x = 218
	ls.size_flags_horizontal = Control.SIZE_FILL
	cols.add_child(ls)
	var right: VBoxContainer = UI.vbox(5)
	for d: Dictionary in list:
		if d.id == dungeon_id:
			_details(d, right)
	cols.add_child(scroller("main", right))
	body.add_child(cols)

func _button(d: Dictionary) -> Control:
	var b := Button.new()
	UI.wire(b)
	b.theme_type_variation = "SlotButton"
	b.custom_minimum_size = Vector2(204, 46)
	if d.id == dungeon_id:
		b.add_theme_stylebox_override("normal", UI.theme.get_stylebox("pressed", "SlotButton"))
	b.pressed.connect(func() -> void:
		dungeon_id = d.id
		refresh())
	var h: HBoxContainer = UI.hbox(5)
	h.set_anchors_preset(Control.PRESET_FULL_RECT)
	h.offset_left = 4
	h.offset_right = -4
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(_picture(d, 40))
	var v: VBoxContainer = UI.vbox(0)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_child(Kit.clipped(str(d.name), UI.COLORS.ivory, true))
	var note := "Em %s" % Game.territory(int(d.territoryId)).get("name", "terra desconhecida")
	var color: Color = UI.COLORS.text2
	if d.expedition != null:
		note = "Expedição volta em " + Kit.rounds(d.expedition.roundsLeft)
		color = UI.COLORS.gold
	elif d.cleared:
		note = "Saqueada"
	v.add_child(Kit.clipped(note, color))
	h.add_child(v)
	for n in [v] + v.get_children() + h.get_children():
		(n as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(h)
	return b

func _picture(d: Dictionary, side: int) -> TextureRect:
	var t := TextureRect.new()
	t.material = Art.team_material(Color("#B5483A"))
	t.texture = Art.piece("dungeons", "cleared" if d.cleared and Art.has("dungeons", "cleared") else str(d.type))
	t.custom_minimum_size = Vector2(side, side)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	return t

func _details(d: Dictionary, box: VBoxContainer) -> void:
	var info := Game.info("dungeons", d.type)
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(8)
	h.add_child(_picture(d, 64))
	var v: VBoxContainer = UI.vbox(2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_child(UI.paragraph(str(d.name), "title"))
	var skulls: HBoxContainer = UI.hbox(0)
	for i in int(d.difficulty):
		skulls.add_child(Kit.icon("skull"))
	UI.tip(skulls, "Dificuldade %d" % int(d.difficulty))
	v.add_child(skulls)
	v.add_child(Kit.para(str(info.get("desc", "")), UI.COLORS.text2))
	h.add_child(v)
	made[1].add_child(h)
	made[1].add_child(Kit.kv("Guardião", str(info.get("bossName", "?")), UI.COLORS.bad_text, "", "skull"))
	var foes: HBoxContainer = UI.hbox(4)
	for m in (info.get("monsters", []) as Array) + [info.get("boss", "troll")]:
		foes.add_child(Kit.figure("units", str(m), Color("#8E9194"), Vector2(44, 42), "idle", Kit.name_of("units", m)))
	made[1].add_child(foes)
	box.add_child(made[0])
	box.add_child(Kit.section("Tesouros possíveis", "loot"))
	box.add_child(Kit.resources_flow(info.get("loot", {})))
	for a in info.get("artifacts", []):
		box.add_child(Kit.chip(Kit.ic(str(a), "trophy"), Kit.name_of("artifacts", a), str(Game.info("artifacts", a).get("desc", "")), UI.COLORS.gold))
	box.add_child(Kit.button("Ver no mapa", func() -> void: screen.focus_territory(int(d.territoryId)), "eye"))
	box.add_child(Kit.section("Expedição", "tent"))
	if d.expedition != null:
		box.add_child(Kit.para("%d aventureiros estão lá dentro. Notícias em %s." % [int(d.expedition.adventurers), Kit.rounds(d.expedition.roundsLeft)], UI.COLORS.gold))
		return
	if not Kit.pending({"type": "explore", "dungeonId": d.id}).is_empty():
		box.add_child(Kit.chip("check", "Expedição parte ao fim da rodada", "Cancele em Ordens, na barra inferior.", UI.COLORS.good_text))
		return
	if not d.available:
		box.add_child(Kit.reason(str(d.reason) if str(d.reason) != "" else "Indisponível."))
		return
	var most := mini(60, int(Game.me().maxAdventurers))
	party = clampi(party, 1, maxi(1, most))
	var line: HBoxContainer = UI.hbox(5)
	var value := Kit.bold(str(party), UI.COLORS.gold)
	value.custom_minimum_size.x = 22
	value.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var costs: HBoxContainer = UI.hbox(4)
	costs.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var update := func() -> void:
		value.text = str(party)
		UI.clear(costs)
		var total := {}
		for r in Game.me().adventurerCost:
			total[r] = float(Game.me().adventurerCost[r]) * party
		costs.add_child(UI.cost_row(total, Game.me().available))
	line.add_child(Kit.text("Aventureiros"))
	line.add_child(Kit.slider(1, maxi(1, most), party, func(x: float) -> void:
		party = int(x)
		update.call()))
	line.add_child(value)
	box.add_child(line)
	for o in d.odds:
		var c := float(o.chance)
		c = c / 100.0 if c > 1.0 else c
		var row: HBoxContainer = UI.hbox(5)
		var l := Kit.text("Com %d" % int(o.adventurers), UI.COLORS.text2)
		l.custom_minimum_size.x = 48
		row.add_child(l)
		var bar: ProgressBar = UI.bar(c, 1.0, UI.COLORS.green if c >= 0.6 else (UI.COLORS.gold if c >= 0.35 else UI.COLORS.red), Vector2(80, 8))
		bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(bar)
		var pc := Kit.bold(Kit.percent(c))
		pc.custom_minimum_size.x = 30
		pc.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		row.add_child(pc)
		box.add_child(row)
	box.add_child(Kit.tabs(CAUTION, caution, func(id: String) -> void:
		caution = id
		refresh()))
	for c in CAUTION:
		if c[0] == caution:
			box.add_child(Kit.para(c[2], UI.COLORS.text2))
	var row: HBoxContainer = UI.hbox(5)
	row.add_child(costs)
	row.add_child(Kit.button("Enviar expedição", func() -> void: order({"type": "explore", "dungeonId": d.id, "adventurers": party, "caution": caution}, "door", "A expedição parte ao fim da rodada."), "torch", "primary"))
	box.add_child(row)
	update.call()
