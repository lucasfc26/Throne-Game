extends "res://scripts/panels/base.gd"
## Painel lateral da cidade: uma construcao em detalhe ou o cardapio de obras.
const BuildList := preload("res://scripts/panels/build_list.gd")
const LINKS := {"market": ["Abrir o câmbio", "economy", "trade"], "library": ["Tecnologias", "tech", "book"], "council_house": ["Diplomacia", "diplomacy", "diplomacy"], "town_hall": ["Impostos", "economy", "tax"], "tavern": ["Preparar expedição", "explore", "torch"], "headquarters": ["Sala de guerra", "army", "army"], "magic_academy": ["Tecnologias", "tech", "book"]}
var tid := -1
var mode := "build"
var building := ""
var category := "economy"
var city: Control

func _init() -> void:
	super()
	wanted_width = 270

func show_building(id: String) -> void:
	mode = "building"
	building = id
	refresh()

func show_menu(cat := "") -> void:
	mode = "build"
	if cat != "":
		category = cat
	reset_scroll("main")
	refresh()

func header() -> Control:
	icon_id = "hammer"
	title = "Erguer construção" if mode == "build" else Kit.name_of("buildings", building)
	return super()

func close() -> void:
	city.close_card()

func build() -> void:
	var t := Game.territory(tid)
	if not t.has("own"):
		return
	if mode == "build":
		body.add_child(Kit.kv("Espaços usados", "%d de %d" % [int(t.own.slotsUsed), int(t.own.slotsMax)], UI.COLORS.ivory, "Melhorar o castelo abre novos espaços."))
		body.add_child(scroller("main", BuildList.menu(self, t, category, func(id: String) -> void:
			category = id
			reset_scroll("main")
			refresh())))
		return
	var box: VBoxContainer = UI.vbox(6)
	for b: Dictionary in t.buildings:
		if b.type == building:
			var c := CenterContainer.new()
			c.add_child(Kit.building(building, int(b.level), Vector2(192, 150) if building == "castle" else Vector2(144, 132), BuildList.state_of(b), Game.color_of(Game.me().color)))
			box.add_child(c)
			box.add_child(Kit.para(str(Game.info("buildings", building).get("desc", ""))))
			box.add_child(BuildList.row(self, t, b))
			_shortcuts(t, box)
	body.add_child(scroller("main", box))

func _shortcuts(t: Dictionary, box: VBoxContainer) -> void:
	var trains: Array = (t.own.recruitOptions as Array).filter(func(o: Dictionary) -> bool:
		var need: Variant = Game.info("units", o.unit).get("building")
		return str(need.get("type", "")) == building if need is Dictionary else str(need) == building)
	if not trains.is_empty():
		box.add_child(Kit.section("Treina", "army"))
		var row := HFlowContainer.new()
		for o: Dictionary in trains:
			var f := Kit.figure("units", str(o.unit), Game.color_of(Game.me().color), Vector2(42, 40), "idle", Kit.name_of("units", o.unit))
			if not o.available:
				f.modulate = Color(0.5, 0.53, 0.6)
			row.add_child(f)
		box.add_child(row)
		box.add_child(Kit.button("Recrutar", func() -> void:
			var where := tid
			var owner_screen := screen
			owner_screen.close_city()
			owner_screen.open_territory(where, "troops"), "recruit"))
	var link: Array = LINKS.get(building, [])
	if not link.is_empty():
		box.add_child(Kit.button(link[0], func() -> void: screen.open_panel(link[1]), link[2]))
