extends "res://scripts/panels/base.gd"
## Construcoes de todo o reino: escolha o territorio a esquerda, erga e melhore a direita.
const BuildList := preload("res://scripts/panels/build_list.gd")
var tid := -1
var category := "economy"
var tab := "new"

func _init() -> void:
	super()
	title = "Construções"
	icon_id = "hammer"
	wanted_width = 660

func opened() -> void:
	tid = int(args.get("territory", Game.me().get("capitalId", -1)))

func build() -> void:
	var mine: Array = Game.view.territories.filter(func(t: Dictionary) -> bool: return t.has("own"))
	if mine.is_empty():
		body.add_child(Kit.para("Seu reino não tem mais territórios."))
		return
	if not mine.any(func(t: Dictionary) -> bool: return int(t.id) == tid):
		tid = int(mine[0].id)
	var cols: HBoxContainer = UI.hbox(8)
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var list: VBoxContainer = UI.vbox(3)
	for t: Dictionary in mine:
		list.add_child(_territory_button(t))
	var left := scroller("list", list)
	left.custom_minimum_size.x = 176
	left.size_flags_horizontal = Control.SIZE_FILL
	cols.add_child(left)
	var t := Game.territory(tid)
	var right: VBoxContainer = UI.vbox(5)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var top: HBoxContainer = UI.hbox(5)
	top.add_child(Kit.clipped("%s, espaços %d de %d" % [t.name, int(t.own.slotsUsed), int(t.own.slotsMax)], UI.COLORS.title, true))
	top.add_child(Kit.button("Ver cidade", func() -> void: screen.open_city(tid), "home"))
	right.add_child(top)
	right.add_child(Kit.tabs([["new", "Erguer"], ["old", "De pé (%d)" % (t.buildings as Array).size()]], tab, func(id: String) -> void:
		reset_scroll("main")
		tab = id
		refresh()))
	var content: Control
	if tab == "new":
		content = BuildList.menu(self, t, category, func(id: String) -> void:
			reset_scroll("main")
			category = id
			refresh(), true)
	else:
		content = BuildList.existing(self, t, true)
	right.add_child(scroller("main", content))
	cols.add_child(right)
	body.add_child(cols)

func _territory_button(t: Dictionary) -> Control:
	var working: Array = t.buildings.filter(func(b: Dictionary) -> bool: return int(b.get("roundsLeft", 0)) > 0)
	var hurt: Array = t.buildings.filter(func(b: Dictionary) -> bool: return float(b.hp) < float(b.maxHp) * 0.55)
	var b := Button.new()
	UI.wire(b)
	b.theme_type_variation = "SlotButton"
	b.custom_minimum_size = Vector2(164, 38)
	if int(t.id) == tid:
		b.add_theme_stylebox_override("normal", UI.theme.get_stylebox("pressed", "SlotButton"))
	b.pressed.connect(func() -> void:
		reset_scroll("main")
		tid = int(t.id)
		refresh())
	var h: HBoxContainer = UI.hbox(5)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.set_anchors_preset(Control.PRESET_FULL_RECT)
	h.offset_left = 5
	h.offset_right = -5
	var castle := 0
	for x in t.buildings:
		if x.type == "castle":
			castle = int(x.level)
	var pic := Kit.building("castle", castle, Vector2(32, 32), "idle0", Game.color_of(Game.me().color))
	if castle == 0:
		pic.texture = Kit.sheet("village", int(float(t.population) / 150.0))
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(pic)
	var v: VBoxContainer = UI.vbox(0)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var n := Kit.clipped(str(t.name), UI.COLORS.title if int(t.id) == tid else UI.COLORS.ivory, true)
	n.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(n)
	var note := "%d/%d espaços" % [int(t.own.slotsUsed), int(t.own.slotsMax)]
	var color: Color = UI.COLORS.text2
	if not hurt.is_empty():
		note = "Danos a reparar"
		color = UI.COLORS.bad_text
	elif not working.is_empty():
		note = "%s em obra" % ("1 construção" if working.size() == 1 else "%d construções" % working.size())
		color = UI.COLORS.gold
	var l := Kit.clipped(note, color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(l)
	h.add_child(v)
	b.add_child(h)
	return b
