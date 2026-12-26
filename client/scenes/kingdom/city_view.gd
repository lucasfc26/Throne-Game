extends Control
## Cidade viva de um territorio meu: castelo no nivel atual, muralhas, construcoes por bairro, moradores e obras.
const Kit := preload("res://scripts/panels/kit.gd")
const MapData := preload("res://scripts/map/map_data.gd")
const CityPanel := preload("res://scripts/panels/city_panel.gd")
const Ground := preload("res://scenes/kingdom/city_ground.gd")
const Walker := preload("res://scenes/kingdom/city_walker.gd")
const Lot := preload("res://scenes/kingdom/city_lot.gd")
const WORLD_W := 640
const HORIZON := 144
const ROWS: Array[int] = [166, 200, 236]
const STRUCTURES := ["castle", "walls", "gatehouse", "moat", "archer_tower"]
const FOLK := ["villager_m", "villager_f", "merchant", "farmer", "priest", "blacksmith"]
const SIEGE := ["ram", "catapult", "trebuchet", "siege_tower"]
## bairro preferido de cada categoria: [x, linha]
const DISTRICT := {"economy": [90, 1], "social": [250, 2], "admin": [390, 1], "military": [540, 1], "special": [470, 0], "defense": [590, 0]}
const IDLE := ["idle0", "idle1", "idle2", "idle3"]
const TINT := {"clear": Color.WHITE, "rain": Color(0.80, 0.86, 0.95), "storm": Color(0.66, 0.72, 0.88), "fog": Color(0.92, 0.94, 0.96), "snow": Color(0.94, 0.97, 1.0)}
const SKY := {"clear": ["#3E6FA8", "#F0CFA0", 0.42, 1.0], "rain": ["#3C4A62", "#8C97A6", 0.95, 0.0], "storm": ["#232B40", "#5C6478", 1.0, 0.0], "fog": ["#8D9AA8", "#D5D8D4", 0.8, 0.2], "snow": ["#7F95B4", "#E4E8EC", 0.8, 0.2]}
const RIDGES := {"desert": ["#B08A5E", "#8F6A44"], "snow": ["#9FB2CC", "#C3D2E0"], "swamp": ["#5C6E6A", "#3F5242"]}

var screen: Node
var tid := -1
var _world := Node2D.new()
var _sky := ColorRect.new()
var _back := Node2D.new()
var _ground := Ground.new()
var _town := Node2D.new()
var _front := Node2D.new()
var _weather := ColorRect.new()
var _card: Control
var _title: PanelContainer
var _tip: Label
var _items: Array[Dictionary] = []
var _free_slots: Array[Vector2] = []
var _hover := {}
var _pan := 0.0
var _target_pan := 0.0
var _drag := false
var _moved := false
var _step := 0
var _clock := 0.0
var _signature := 0

func show_city(owner_screen: Node, id: int) -> void:
	screen = owner_screen
	tid = id
	mouse_filter = Control.MOUSE_FILTER_STOP
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	clip_contents = true
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_world)
	for n: Node in [_sky, _back, _ground, _town, _front]:
		_world.add_child(n)
	_world.move_child(_ground, 1)
	_town.y_sort_enabled = true
	_sky.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_sky.size = Vector2(WORLD_W, HORIZON + 10)
	var m := ShaderMaterial.new()
	m.shader = load("res://scenes/kingdom/sky.gdshader")
	m.set_shader_parameter("noise", screen.map_view._noise_texture())
	_sky.material = m
	_weather.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_weather)
	_weather.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var wm := ShaderMaterial.new()
	wm.shader = load("res://scripts/map/weather.gdshader")
	wm.set_shader_parameter("noise", screen.map_view._noise_texture())
	_weather.material = wm
	_tip = Kit.bold("")
	_tip.add_theme_stylebox_override("normal", UI.theme.get_stylebox("panel", "TooltipPanel"))
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.visible = false
	_tip.z_index = 5
	add_child(_tip)
	resized.connect(_layout)
	refresh()
	_layout()

func refresh() -> void:
	var t := Game.territory(tid)
	if not t.has("own"):
		screen.close_city.call_deferred()
		return
	var signature := hash([t.buildings, t.own.slotsMax, t.own.slotsUsed, t.garrison, Game.view.weather, int(float(t.population) / 100.0)])
	if signature != _signature:
		_signature = signature
		_rebuild(t)
	_title_bar(t)
	if _card != null:
		_card.refresh()

# --- montagem --------------------------------------------------------------------------------------
func _rebuild(t: Dictionary) -> void:
	for n: Node in [_back, _town, _front]:
		for c in n.get_children():
			c.queue_free()
	_items.clear()
	_hover = {}
	var color := Game.color_of(Game.me().color)
	var biome := maxi(1, MapData.BIOMES.find(str(t.biome)))
	_weather_look(str(t.biome))
	_ground.biome = biome
	_ground.top = HORIZON
	_ground.streets = [ROWS[0] / 16, ROWS[1] / 16, ROWS[2] / 16 + 1]
	_ground.queue_redraw()
	var by_type := {}
	for b: Dictionary in t.buildings:
		by_type[b.type] = b
	var castle: int = int(by_type.castle.level) if by_type.has("castle") else 0
	_backdrop(castle, by_type, color)
	_place_buildings(t, color)
	_front_wall(by_type, color)
	_trees(biome)
	_people(t, color)

func _weather_look(biome: String) -> void:
	var w := str(Game.view.weather)
	var m: ShaderMaterial = _sky.material
	var look: Array = SKY.get(w, SKY.clear)
	m.set_shader_parameter("sky_top", Color(look[0]))
	m.set_shader_parameter("sky_low", Color(look[1]))
	m.set_shader_parameter("clouds", look[2])
	m.set_shader_parameter("sun", look[3])
	var ridges: Array = RIDGES.get(biome, ["#6C7FA0", "#3F6458"])
	m.set_shader_parameter("ridge_far", Color(ridges[0]))
	m.set_shader_parameter("ridge_near", Color(ridges[1]))
	for n: Node2D in [_town, _ground, _front, _back]:
		n.modulate = TINT.get(w, Color.WHITE)
	(_weather.material as ShaderMaterial).set_shader_parameter("kind", {"clear": 0, "rain": 1, "storm": 2, "fog": 3, "snow": 4}.get(w, 0))
	_weather.visible = w != "clear"

func _fort(id: String, col: int, row := 0) -> Texture2D:
	var e: Dictionary = Art.manifest.fort.get(id, {})
	if e.is_empty():
		return null
	return Art.region(e.file, Rect2(clampi(col, 0, int(e.get("cols", 1)) - 1) * float(e.w), clampi(row, 0, int(e.get("rows", 1)) - 1) * float(e.h), e.w, e.h))

func _sprite(parent: Node2D, tex: Texture2D, pos: Vector2, color := Color.WHITE) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = tex
	s.centered = false
	s.position = pos
	if color != Color.WHITE:
		s.material = Art.team_material(color)
	parent.add_child(s)
	return s

func _effect(parent: Node2D, id: String, pos: Vector2) -> void:
	if Art.has("effects", id):
		var fx := Art.sprite("effects", id, Color.WHITE, "default")
		fx.position = pos
		fx.frame = randi() % maxi(1, fx.sprite_frames.get_frame_count(fx.animation))
		parent.add_child(fx)

func _damage(b: Dictionary) -> int:
	var r := float(b.hp) / maxf(1.0, float(b.get("maxHp", b.hp)))
	return 2 if r <= 0.05 else (1 if r < 0.55 else 0)

func _backdrop(castle: int, by_type: Dictionary, color: Color) -> void:
	var trees := _fort("tree_line", 0)
	if trees:
		for x in range(0, WORLD_W, 256):
			_sprite(_back, trees, Vector2(x, HORIZON - 58)).modulate = Color(0.72, 0.80, 0.90)
	var town := _fort("town", 0)
	if town and castle >= 2:
		for x: int in [-40, 424]:
			_sprite(_back, town, Vector2(x, HORIZON - 66)).modulate = Color(0.80, 0.84, 0.92)
	if by_type.has("walls") and int(by_type.walls.level) > 0:
		var walls := int(by_type.walls.level)
		var d := _damage(by_type.walls)
		for x in range(0, WORLD_W, 32):
			_sprite(_back, _fort("wall", walls - 1, d), Vector2(x, HORIZON - 36), color)
		for x: int in [64, 528]:
			_sprite(_back, _fort("tower", mini(walls, 3) - 1, d), Vector2(x, HORIZON - 80), color)
		_items.append({"id": "walls", "rect": Rect2(0, HORIZON - 36, WORLD_W, 40), "node": null, "b": by_type.walls, "order": -10})
	if castle > 0:
		var s := _sprite(_back, _fort("castle_battle", castle - 1, _damage(by_type.castle)), Vector2(WORLD_W / 2 - 80, HORIZON - 148), color)
		_items.append({"id": "castle", "rect": Rect2(WORLD_W / 2 - 76, HORIZON - 140, 152, 148), "node": s, "b": by_type.castle, "order": 0})
		if int(by_type.castle.get("roundsLeft", 0)) > 0:
			for x: int in [-60, 12]:
				_sprite(_back, Kit.sheet("construction", 1), Vector2(WORLD_W / 2 + x, HORIZON - 40))
	else:
		_sprite(_back, Kit.sheet("village", 3), Vector2(WORLD_W / 2 - 24, HORIZON - 36), color)

func _slots() -> Array[Vector2]:
	var out: Array[Vector2] = []
	for r in ROWS.size():
		var start := 58 if r == 1 else 34
		for i in 12:
			var x := start + i * 52
			var away := absi(x - WORLD_W / 2)
			if x > WORLD_W - 26 or away < 30 or (r == 0 and away < 92):
				continue
			out.append(Vector2(x, ROWS[r]))
	return out

func _place_buildings(t: Dictionary, color: Color) -> void:
	var free := _slots()
	var list: Array = (t.buildings as Array).filter(func(b: Dictionary) -> bool: return b.type not in STRUCTURES)
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return str(a.type) < str(b.type))
	for b: Dictionary in list:
		if free.is_empty():
			break
		var want: Array = DISTRICT.get(str(Game.info("buildings", b.type).get("category", "social")), [320, 1])
		if b.type == "port":
			want = [30, 2]
		var best := 0
		var score := INF
		for i in free.size():
			var s := absf(free[i].x - float(want[0])) + absf(float(ROWS.find(int(free[i].y))) - float(want[1])) * 60.0
			if s < score:
				score = s
				best = i
		var p := free[best]
		free.remove_at(best)
		_building(b, p, color)
	# lotes livres convidam a construir
	free.sort_custom(func(a: Vector2, b: Vector2) -> bool: return absf(a.x - WORLD_W / 2.0) < absf(b.x - WORLD_W / 2.0))
	var lots := clampi(int(t.own.slotsMax) - int(t.own.slotsUsed), 0, free.size())
	for i in lots:
		var n := Lot.new()
		n.position = free[i]
		_town.add_child(n)
		_items.append({"id": "", "rect": Rect2(free[i].x - 20, free[i].y - 22, 40, 26), "node": n, "b": {}, "order": free[i].y - 1})
	_free_slots = free.slice(lots)

func _building(b: Dictionary, p: Vector2, color: Color) -> void:
	var id := str(b.type)
	var e: Dictionary = Art.manifest.buildings.get(id, {})
	var foot: Array = e.get("foot", [22, 42])
	var state: String = ["", "damaged", "destroyed"][_damage(b)]
	var frames: Array[Texture2D] = []
	for i in (4 if state == "" else 1):
		frames.append(Art.building(id, maxi(1, int(b.level)), IDLE[i] if state == "" else state))
	var s: Sprite2D = null
	if int(b.level) > 0:
		s = _sprite(_town, frames[0], p, color)
		s.offset = -Vector2(foot[0], foot[1])
	if int(b.get("roundsLeft", 0)) > 0:
		var c := _sprite(_town, Kit.sheet("construction", clampi(3 - int(b.roundsLeft), 0, 3)), p + Vector2(0, 0.5))
		c.offset = -Vector2(22, 42)
		if s == null:
			s = c
		var man := Art.sprite("characters", "blacksmith", color, "work")
		man.position = p + Vector2(17, 4)
		man.scale.x = -1
		_town.add_child(man)
	_items.append({"id": id, "rect": Rect2(p.x - 22, p.y - 40, 44, 44), "node": s, "b": b, "order": p.y, "frames": frames, "phase": randi() % 4})
	if state != "":
		_effect(_town, "fire" if state == "damaged" else "smoke", p + Vector2(4, 1))

func _front_wall(by_type: Dictionary, color: Color) -> void:
	var y := ROWS[2] + 14
	if by_type.has("moat"):
		for x in range(0, WORLD_W, 64):
			_sprite(_front, _fort("moat", 0), Vector2(x, y + 30))
	if not by_type.has("walls") or int(by_type.walls.level) <= 0:
		return
	var d := _damage(by_type.walls)
	for x in range(0, WORLD_W, 32):
		if absi(x + 16 - WORLD_W / 2) >= 32:
			_sprite(_front, _fort("wall", int(by_type.walls.level) - 1, d), Vector2(x, y), color)
	var gate: Dictionary = by_type.get("gatehouse", by_type.walls)
	var gate_level: int = maxi(1, int(gate.level)) if by_type.has("gatehouse") else 1
	_sprite(_front, _fort("gate", gate_level - 1, d), Vector2(WORLD_W / 2 - 32, y - 14), color)
	_items.append({"id": str(gate.type), "rect": Rect2(WORLD_W / 2 - 32, y - 14, 64, 60), "node": null, "b": gate, "order": 999})
	if by_type.has("archer_tower") and int(by_type.archer_tower.level) > 0:
		for x: int in [96, 496]:
			var s := _sprite(_front, _fort("tower", int(by_type.archer_tower.level) - 1, _damage(by_type.archer_tower)), Vector2(x, y - 34), color)
			_items.append({"id": "archer_tower", "rect": Rect2(x, y - 34, 48, 90), "node": s, "b": by_type.archer_tower, "order": 1000})
	_items.append({"id": "walls", "rect": Rect2(0, y, WORLD_W, 48), "node": null, "b": by_type.walls, "order": 998})

func _trees(biome: int) -> void:
	var ids: Array = []
	for id: String in Art.manifest.decor:
		var e: Dictionary = Art.manifest.decor[id]
		if (e.biomes as Array).has(MapData.BIOMES[biome]) and int(e.w) <= 36 and int(e.get("frames", 1)) == 1 and int(e.h) >= 14 and not id.begins_with("ruins") and id not in ["standing_stones", "bones", "wolf", "deer", "signpost", "sea_rocks", "dead_a", "dead_b"]:
			ids.append(id)
	if ids.is_empty():
		return
	for p in _free_slots:
		for k in 2:
			var h := MapData.hash2(int(p.x), int(p.y), tid * 7 + k)
			if h % 5 == 0:
				continue
			var e: Dictionary = Art.manifest.decor[ids[h % ids.size()]]
			var s := _sprite(_town, Art.region(e.file, Rect2(e.get("x", 0), e.get("y", 0), e.w, e.h)), p + Vector2(k * 24 - 14 + h % 7, (h / 7) % 7 - 4))
			s.offset = -Vector2(e.foot[0], e.foot[1])

func _people(t: Dictionary, color: Color) -> void:
	var walkers: Array = []
	for i in clampi(int(float(t.population) / 60.0), 4, 18):
		walkers.append(["characters", FOLK[randi() % FOLK.size()]])
	var soldiers := 0
	var garrison: Dictionary = t.garrison if t.garrison is Dictionary else {}
	for u: String in garrison:
		if int(garrison[u]) > 0 and u not in SIEGE:
			for i in clampi(int(float(garrison[u]) / 20.0), 1, 3):
				if soldiers < 9:
					soldiers += 1
					walkers.append(["units", u])
	for w: Array in walkers:
		var base := Art.sprite(w[0], w[1], color, "walk")
		var s := Walker.new()
		s.sprite_frames = base.sprite_frames
		s.centered = false
		s.offset = base.offset
		s.material = base.material
		base.free()
		s.position.y = [ROWS[0] + 6.0, ROWS[1] + 7.0, ROWS[2] + 9.0][randi() % 3] + randf_range(-3.0, 3.0)
		_town.add_child(s)
		s.start(16, WORLD_W - 16, randf_range(9.0, 16.0))
	var walls := (t.buildings as Array).filter(func(b: Dictionary) -> bool: return b.type == "walls" and int(b.level) > 0)
	if not walls.is_empty() and int(garrison.get("archer", 0)) > 0:
		for x: int in [176, 432, 240]:
			var g := Art.sprite("units", "archer", color, "idle")
			var level := int(walls[0].level)
			var walk: Array = Art.manifest.fort.wall.get("walk_y", [27, 21, 16, 12])
			g.position = Vector2(x, ROWS[2] + 14 + float(walk[clampi(level - 1, 0, 3)]))
			_front.add_child(g)
			# o parapeito da frente cobre os pes do vigia
			_sprite(_front, _fort("wall_front", level - 1, _damage(walls[0])), Vector2(x / 32 * 32, ROWS[2] + 14), color)

# --- interface -------------------------------------------------------------------------------------
func _title_bar(t: Dictionary) -> void:
	if _title:
		_title.queue_free()
	_title = UI.panel("dark")
	var row: HBoxContainer = UI.hbox(9)
	_title.add_child(row)
	row.add_child(Kit.emblem(Game.me(), 24))
	var v: VBoxContainer = UI.vbox(0)
	v.add_child(UI.label(str(t.name), "title"))
	var facts: HBoxContainer = UI.hbox(9)
	facts.add_child(Kit.chip("population", Kit.grouped(t.population), "População"))
	facts.add_child(Kit.chip("sword", Kit.grouped(Kit.count(t.garrison)), "Guarnição"))
	facts.add_child(Kit.chip("hammer", "%d/%d" % [int(t.own.slotsUsed), int(t.own.slotsMax)], "Espaços de construção"))
	v.add_child(facts)
	row.add_child(v)
	# com o painel aberto a placa encolhe para nao cobrir o castelo
	if _card == null:
		row.add_child(Kit.button("Erguer", func() -> void: open_card().show_menu(), "hammer", "primary"))
		row.add_child(Kit.button("Voltar ao mapa", _back_to_map, "map"))
	else:
		row.add_child(UI.icon_button("map", "Voltar ao mapa", _back_to_map))
	for b in row.get_children():
		if b is Button:
			b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			b.focus_mode = Control.FOCUS_NONE
	add_child(_title)
	_title.position = Vector2(78, 40)

func _back_to_map() -> void:
	var owner_screen := screen
	var where := tid
	owner_screen.close_city()
	owner_screen.focus_territory(where)

func open_card() -> Control:
	if _card == null:
		_card = CityPanel.new()
		_card.city = self
		_card.tid = tid
		add_child(_card)
		_card.setup(screen)
		_title_bar(Game.territory(tid))
	_layout()
	return _card

func close_card() -> void:
	if _card:
		_card.queue_free()
		_card = null
		Sfx.play("close")
		_title_bar(Game.territory(tid))
		_layout()

func escape() -> void:
	if _card:
		close_card()
	else:
		screen.close_city()

func _layout() -> void:
	if size.x <= 0.0:
		return
	# menor escala que cobre a largura e cai em pixels inteiros da janela
	var screen_scale := maxf(0.5, get_viewport().get_screen_transform().get_scale().x)
	var need := maxf((size.x - 70.0) / WORLD_W, 1.3)
	var k := ceilf(need * screen_scale) / screen_scale
	if k > 1.7:
		k = maxf(need, 1.5)
	_world.scale = Vector2(k, k)
	# a base da cena encosta na barra inferior
	_world.position.y = roundf(size.y - 34.0 - (ROWS[2] + 50) * k)
	_sky.position.y = minf(0.0, floorf(-_world.position.y / k))
	_sky.size.y = HORIZON + 10 - _sky.position.y
	(_sky.material as ShaderMaterial).set_shader_parameter("size_px", _sky.size)
	_apply_pan()
	if _card:
		_card.position = Vector2(size.x - _card.wanted_width - 3, 35)
		_card.size = Vector2(_card.wanted_width, size.y - 72)

func _apply_pan() -> void:
	var k := _world.scale.x
	var free_w := size.x - 70.0 - (float(_card.wanted_width) if _card else 0.0)
	var slack := maxf(0.0, (WORLD_W * k - free_w) * 0.5)
	_target_pan = clampf(_target_pan, -slack, slack)
	_pan = clampf(_pan, -slack, slack)
	_world.position.x = roundf(70.0 + free_w * 0.5 - WORLD_W * k * 0.5 - _pan)
	(_sky.material as ShaderMaterial).set_shader_parameter("pan", _pan)

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_drag = true
			_moved = false
		else:
			_drag = false
			if not _moved:
				_click()
	elif event is InputEventMouseMotion:
		if _drag and absf(event.relative.x) > 0.0:
			_moved = _moved or absf(event.relative.x) > 2.0
			_target_pan -= event.relative.x
			_pan = _target_pan
			_apply_pan()
		_find_hover(event.position)

func _find_hover(at: Vector2) -> void:
	var w := (at - _world.position) / _world.scale
	var best := {}
	for it in _items:
		if (it.rect as Rect2).has_point(w) and (best.is_empty() or float(it.order) > float(best.order)):
			best = it
	if not is_same(best, _hover) and not (best.is_empty() and _hover.is_empty()):
		_glow(_hover, false)
		_hover = best
		_glow(best, true)
		mouse_default_cursor_shape = Control.CURSOR_ARROW if best.is_empty() else Control.CURSOR_POINTING_HAND
		if not best.is_empty():
			Sfx.play("hover")
	_tip.visible = not best.is_empty()
	if best.is_empty():
		return
	if best.id == "":
		_tip.text = "Lote livre: clique para construir"
	else:
		_tip.text = "%s, nível %d" % [Kit.name_of("buildings", best.id), int(best.b.level)]
		if int(best.b.get("roundsLeft", 0)) > 0:
			_tip.text += " (em obra, %s)" % Kit.rounds(best.b.roundsLeft)
	_tip.reset_size()
	_tip.position = (at + Vector2(14, 14)).min(size - _tip.size - Vector2(6, 40))

func _glow(it: Dictionary, on: bool) -> void:
	if not it.is_empty() and it.node != null and is_instance_valid(it.node):
		(it.node as Node2D).modulate = Color(1.28, 1.24, 1.12) if on else Color.WHITE

func _click() -> void:
	if _hover.is_empty():
		return
	Sfx.play("open")
	if _hover.id == "":
		open_card().show_menu()
	else:
		open_card().show_building(_hover.id)

func _process(delta: float) -> void:
	_clock += delta
	if _clock > 0.18:
		_clock = 0.0
		_step += 1
		for it in _items:
			if it.has("frames") and it.frames.size() > 1 and it.node != null and is_instance_valid(it.node) and int(it.b.level) > 0:
				(it.node as Sprite2D).texture = it.frames[(_step + int(it.phase)) % 4]
	var dir := 0.0
	var typing := get_viewport().gui_get_focus_owner() is LineEdit
	if not UI.has_modal() and not typing:
		if Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT):
			dir -= 1.0
		if Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT):
			dir += 1.0
	_target_pan += dir * 420.0 * delta
	if absf(_target_pan - _pan) > 0.3:
		_pan = lerpf(_pan, _target_pan, minf(1.0, delta * 10.0))
		_apply_pan()
	if _weather.visible:
		(_weather.material as ShaderMaterial).set_shader_parameter("view_size", size)
		(_weather.material as ShaderMaterial).set_shader_parameter("camera", Vector2(_pan, 0).floor())
