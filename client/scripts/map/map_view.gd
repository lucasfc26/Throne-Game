extends Node2D
## O mundo visivel: solo, fronteiras, cidades, exercitos, nevoa, clima, camera e reproducao das marchas.
signal territory_clicked(id: int)
signal army_clicked(id: String)
signal hover_changed(id: int, army_id: String)
signal camera_changed
signal march_finished

const MapData := preload("res://scripts/map/map_data.gd")
const Terrain := preload("res://scripts/map/terrain.gd")
const Decor := preload("res://scripts/map/decor.gd")
const Settlement := preload("res://scripts/map/settlement.gd")
const ArmyNode := preload("res://scripts/map/army_node.gd")
const Birds := preload("res://scripts/map/birds.gd")
const Routes := preload("res://scripts/map/routes.gd")
const Kit := preload("res://scripts/panels/kit.gd")
const WEATHER_KIND := {"clear": 0, "rain": 1, "storm": 2, "fog": 3, "snow": 4}
const SLOTS: Array[Vector2] = [Vector2(0, 22), Vector2(-48, 20), Vector2(48, 20), Vector2(-30, 54), Vector2(30, 54), Vector2(-78, 40), Vector2(78, 40)]
## Palpites de tamanho do servidor em forma curta para caber na plaquinha; o texto inteiro fica na dica
const SHORT_HINT := {"sem defesa": "0", "um punhado de homens": "punhado", "algumas dezenas": "dezenas", "cerca de cem homens": "~100", "algumas centenas": "centenas", "um grande exército": "grande", "uma força colossal": "colossal"}

var data := MapData.new()
var camera := Camera2D.new()
var zoom_level := 2
var hover_id := -1
var selected_id := -1
var playing := false
var edge_scroll := false
var input_enabled := true
## Area da tela coberta por paineis: [esquerda, topo, direita, base]
var insets := Rect2(64, 32, 0, 36)
var terrain := Terrain.new()
var routes := Routes.new()
var preview_route := Routes.new()

var _ysort := Node2D.new()
var _fx := Node2D.new()
var _labels := Node2D.new()
var _borders := ColorRect.new()
var _veil := ColorRect.new()
var _clouds := ColorRect.new()
var _weather := ColorRect.new()
var _birds := Birds.new()
var _decor: Decor
var _settlements := {}
var _armies := {}
var _label_nodes := {}
var _anim_t := 0.0
var _step := 0
var _drag := false
var _drag_from := Vector2.ZERO
var _moved := false
var _target := Vector2.ZERO
var _zoom_tween: Tween
var _skip := false
var _hidden_armies := {}
var _ground_marks := Node2D.new()
var _flash := 0.0
var _hover_army := ""
var _shown_path: Array = []

func _ready() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	add_child(terrain)
	for pair in [[_borders, "borders", 7], [_veil, "explored", 60], [_clouds, "clouds", 62]]:
		var r: ColorRect = pair[0]
		var m := ShaderMaterial.new()
		m.shader = load("res://scripts/map/%s.gdshader" % pair[1])
		r.material = m
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		r.z_index = pair[2]
		add_child(r)
	_ground_marks.z_index = 8
	add_child(_ground_marks)
	routes.z_index = 9
	add_child(routes)
	_ysort.y_sort_enabled = true
	_ysort.z_index = 10
	add_child(_ysort)
	preview_route.z_index = 40
	preview_route.highlight = true
	add_child(preview_route)
	terrain.fog_edge.z_index = 64
	terrain.fog.z_index = 65
	add_child(terrain.fog_edge)
	add_child(terrain.fog)
	_birds.z_index = 66
	add_child(_birds)
	_labels.z_index = 70
	add_child(_labels)
	_fx.z_index = 72
	add_child(_fx)
	(_clouds.material as ShaderMaterial).set_shader_parameter("noise", _noise_texture())
	var layer := CanvasLayer.new()
	layer.layer = 2
	add_child(layer)
	_weather.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var wm := ShaderMaterial.new()
	wm.shader = load("res://scripts/map/weather.gdshader")
	wm.set_shader_parameter("noise", _noise_texture())
	_weather.material = wm
	layer.add_child(_weather)
	_weather.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_decor = Decor.new(_ysort)
	camera.zoom = Vector2(2, 2)
	add_child(camera)
	camera.make_current()
	get_viewport().size_changed.connect(_clamp_camera)

static var _noise_cache: Texture2D
func _noise_texture() -> Texture2D:
	if _noise_cache == null:
		var n := FastNoiseLite.new()
		n.frequency = 0.012
		n.fractal_octaves = 4
		_noise_cache = ImageTexture.create_from_image(n.get_seamless_image(256, 256))
	return _noise_cache

# --- sincronizacao com o servidor -----------------------------------------------------------------
func sync_map() -> void:
	if Game.map.is_empty() or Game.view.is_empty():
		return
	data.load_map(Game.map)
	data.load_view(Game.view)
	terrain.rebuild(data)
	for r: ColorRect in [_borders, _veil, _clouds]:
		r.size = data.size_px()
		(r.material as ShaderMaterial).set_shader_parameter("map_size", Vector2(data.width, data.height))
	(_clouds.material as ShaderMaterial).set_shader_parameter("map_px", data.size_px())
	_birds.area = data.size_px()
	sync_view()

func sync_view() -> void:
	if data.width == 0:
		sync_map()
		return
	data.load_view(Game.view)
	terrain._roads()
	_update_textures()
	var reserved := {}
	for t: Dictionary in Game.view.get("territories", []):
		var id := int(t.id)
		if not _settlements.has(id):
			var s := Settlement.new()
			add_child(s)
			_settlements[id] = s
		_settlements[id].sync(t, _owner_color(t), _ysort)
		if t.vis != "unknown":
			var c := Vector2i(int(t.center[0]), int(t.center[1]))
			var castle: bool = t.buildings.any(func(b: Dictionary) -> bool: return b.type == "castle")
			_reserve(reserved, c, 3 if castle else 2, -4 if castle else -2, 3)
			for b: Dictionary in t.buildings:
				var site := int(b.get("site", -1))
				if site >= 0 and site < t.sites.size():
					_reserve(reserved, Vector2i(int(t.sites[site][0]), int(t.sites[site][1])), 1, -1, 1)
	_decor.rebuild(data, reserved)
	_sync_labels()
	_sync_armies()
	_sync_weather()
	_sync_dungeons()

func _reserve(into: Dictionary, c: Vector2i, half: int, from: int, to: int) -> void:
	for y in range(from, to + 1):
		for x in range(-half, half + 1):
			into[c + Vector2i(x, y)] = true

func _owner_color(t: Dictionary) -> Color:
	var k := Game.kingdom(t.ownerId) if t.ownerId != null else {}
	return Game.color_of(k.get("color"))

func _update_textures() -> void:
	var owners := Image.create(data.width, data.height, false, Image.FORMAT_RGBA8)
	var terr := Image.create(data.width, data.height, false, Image.FORMAT_RGBA8)
	var vis := Image.create(data.width, data.height, false, Image.FORMAT_R8)
	terr.fill(Color(0, 0, 0, 1))
	var index := {}
	var i := 2
	for k in Game.view.get("kingdoms", []):
		index[k.id] = i
		i += 1
	var visible_tiles: Array[int] = []
	for t: Dictionary in Game.view.get("territories", []):
		var id := int(t.id)
		var color := _owner_color(t)
		color.a = 0.0
		if t.vis != "unknown":
			color.a = float(index.get(t.ownerId, 1)) / 255.0
		var code := Color(float((id + 1) % 256) / 255.0, float((id + 1) / 256) / 255.0, 0, 1)
		var v := 1.0 if t.vis == "visible" else 0.5
		for tile: int in data.tiles_of.get(id, PackedInt32Array()):
			var x := tile % data.width
			var y := tile / data.width
			owners.set_pixel(x, y, color)
			terr.set_pixel(x, y, code)
			vis.set_pixel(x, y, Color(v, 0, 0))
			if v == 1.0:
				visible_tiles.append(tile)
	# a agua acompanha a visao da costa mais proxima
	var depth := {}
	var frontier := visible_tiles
	for step in 5:
		var next: Array[int] = []
		for tile in frontier:
			var c := Vector2i(tile % data.width, tile / data.width)
			for d in MapData.DIRS:
				var n := data.index(c + d)
				if n >= 0 and data.biome[n] == 0 and data.territory[n] < 0 and not depth.has(n):
					depth[n] = true
					next.append(n)
					vis.set_pixel(n % data.width, n / data.width, Color(1, 0, 0))
		frontier = next
	for n in data.biome.size():
		if data.biome[n] == 0 and data.territory[n] < 0 and not depth.has(n):
			vis.set_pixel(n % data.width, n / data.width, Color(0.5, 0, 0))
	var bm: ShaderMaterial = _borders.material
	bm.set_shader_parameter("owner_tex", ImageTexture.create_from_image(owners))
	bm.set_shader_parameter("terr_tex", ImageTexture.create_from_image(terr))
	(_veil.material as ShaderMaterial).set_shader_parameter("vis_tex", ImageTexture.create_from_image(vis))

func _sync_weather() -> void:
	var w := str(Game.view.get("weather", "clear"))
	(_weather.material as ShaderMaterial).set_shader_parameter("kind", WEATHER_KIND.get(w, 0))
	_weather.visible = w != "clear"
	_clouds.visible = true
	var cm: ShaderMaterial = _clouds.material
	cm.set_shader_parameter("amount", 0.20 if w == "clear" else 0.34)
	cm.set_shader_parameter("cover", 0.56 if w == "clear" else 0.44)
	_birds.visible = w in ["clear", "fog"]
	terrain.modulate = {"rain": Color(0.86, 0.90, 0.98), "storm": Color(0.72, 0.78, 0.92), "snow": Color(0.95, 0.98, 1.05), "fog": Color(0.93, 0.95, 0.97)}.get(w, Color.WHITE)
	_ysort.modulate = terrain.modulate

func _sync_dungeons() -> void:
	for c in _ground_marks.get_children():
		c.queue_free()
	for n in _ysort.get_children():
		if n.has_meta("dungeon"):
			n.queue_free()
	for d: Dictionary in Game.view.get("dungeons", []):
		if data.vis.get(int(d.territoryId), "unknown") == "unknown":
			continue
		var s := Sprite2D.new()
		s.texture = Art.piece("dungeons", "cleared" if d.cleared and Art.has("dungeons", "cleared") else str(d.type))
		s.centered = false
		s.offset = Vector2(-24, -42)
		s.position = dungeon_px(d)
		s.set_meta("dungeon", d.id)
		s.material = Art.team_material(Color("#B5483A"))
		_ysort.add_child(s)

## Ladrilho livre e estavel para a entrada da masmorra dentro do territorio
func dungeon_px(d: Dictionary) -> Vector2:
	var id := int(d.territoryId)
	var center: Vector2i = data.centers.get(id, Vector2i.ZERO)
	var t := Game.territory(id)
	var best := center + Vector2i(4, -3)
	var best_score := -1.0e9
	for tile: int in data.tiles_of.get(id, PackedInt32Array()):
		var c := Vector2i(tile % data.width, tile / data.width)
		if data.biome[tile] <= 0 or data.roads.has(tile) or data.rivers.has(tile):
			continue
		var edge := 0.0
		for off in [Vector2i(-1, 0), Vector2i(1, 0), Vector2i(0, -1), Vector2i(0, -2), Vector2i(0, 1)]:
			if data.territory_at(c + off) != id:
				edge -= 4.0
		var near := 99.0
		for site in t.get("sites", []):
			near = minf(near, Vector2(c).distance_to(Vector2(site[0], site[1])))
		var score := minf(near, 4.0) * 2.0 - absf(Vector2(c).distance_to(Vector2(center)) - 5.0) + edge + MapData.rand01(c.x, c.y, 3)
		if score > best_score:
			best_score = score
			best = c
	return data.cell_px(best) + Vector2(0, 6)

# --- rotulos ---------------------------------------------------------------------------------------
func _sync_labels() -> void:
	var guarded := {}
	for a: Dictionary in Game.view.get("armies", []):
		guarded[int(a.territoryId)] = true
	for t: Dictionary in Game.view.get("territories", []):
		var id := int(t.id)
		var k := Game.kingdom(t.ownerId) if t.ownerId != null else {}
		var extra: Array[String] = []
		if t.has("own"):
			if t.buildings.any(func(b: Dictionary) -> bool: return int(b.get("roundsLeft", 0)) > 0):
				extra.append("build")
			if not (t.own.training as Array).is_empty():
				extra.append("recruit")
			if t.get("unrest") != null and float(t.unrest) >= 40.0:
				extra.append("unrest")
		for e in Game.view.get("events", []):
			if e.territoryId != null and int(e.territoryId) == id:
				extra.append("event")
		var signature := hash([t.name, t.vis, t.ownerId, t.capitalOf, extra, guarded.has(id)])
		if _label_nodes.has(id):
			if _label_nodes[id].get_meta("sig") == signature:
				continue
			_label_nodes[id].queue_free()
			_label_nodes.erase(id)
		if t.vis == "unknown":
			continue
		var n := Node2D.new()
		n.set_meta("sig", signature)
		n.position = data.center_px(id) + Vector2(0, 32 if guarded.has(id) else 14)
		var style := UI.flat(Color("#10161FD8") if k.is_empty() else Color(Game.color_of(k.color).darkened(0.62), 0.92), Color("#3A2A1C") if k.is_empty() else Game.color_of(k.color), 1, 1)
		style.set_content_margin_all(2)
		style.content_margin_left = 4
		style.content_margin_right = 4
		style.content_margin_top = 0
		style.content_margin_bottom = 1
		var p := PanelContainer.new()
		p.theme = UI.theme
		p.add_theme_stylebox_override("panel", style)
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var row := UI.hbox(3)
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		if not k.is_empty() and t.capitalOf != null:
			row.add_child(_plain_icon("emblem_" + str(k.emblem), "crown"))
		var l: Label = UI.label(str(t.name), "body", Color("#F7EFD9") if not k.is_empty() else UI.COLORS.text2)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(l)
		for x in extra:
			row.add_child(_plain_icon(x, x))
		p.add_child(row)
		n.add_child(p)
		_labels.add_child(n)
		_label_nodes[id] = n
		p.reset_size()
		p.position = Vector2(-roundf(p.size.x / 2.0), 15 if guarded.has(id) else 0)
	_scale_labels()

func _plain_icon(id: String, fallback: String) -> TextureRect:
	var i: TextureRect = UI.icon(Kit.ic(id, fallback), 16)
	i.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return i

func _scale_labels() -> void:
	var s := Vector2.ONE / camera.zoom
	for id in _label_nodes:
		_label_nodes[id].scale = s
	for a in _armies:
		(_armies[a].plate as Node2D).scale = s

# --- exercitos -------------------------------------------------------------------------------------
func _sync_armies() -> void:
	var seen := {}
	var per_territory := {}
	for a: Dictionary in Game.view.get("armies", []):
		var id := str(a.id)
		var t := int(a.territoryId)
		if not data.centers.has(t) or data.vis.get(t, "unknown") == "unknown":
			continue
		seen[id] = true
		var slot := int(per_territory.get(t, 0))
		per_territory[t] = slot + 1
		if not _armies.has(id):
			var n := ArmyNode.new()
			_ysort.add_child(n)
			var plate := Node2D.new()
			_labels.add_child(plate)
			_armies[id] = {"node": n, "plate": plate, "sig": 0}
		var entry: Dictionary = _armies[id]
		var node: ArmyNode = entry.node
		var info := a.duplicate()
		var path: Variant = a.get("path")
		info["camp"] = (path == null or (path as Array).is_empty()) and str(a.get("mode", "")) in ["hold", "<null>", "null", ""]
		node.setup(info)
		node.position = data.center_px(t) + SLOTS[slot % SLOTS.size()] + Vector2(0, 12 * (slot / SLOTS.size()))
		node.visible = not _hidden_armies.has(id)
		var facing := Vector2.RIGHT
		if path is Array and not (path as Array).is_empty() and data.centers.has(int(path[0])):
			facing = data.center_px(int(path[0])) - node.position
		node.walk(false, facing)
		_plate(entry, a)
	for id in _armies.keys():
		if not seen.has(id):
			_armies[id].node.queue_free()
			_armies[id].plate.queue_free()
			_armies.erase(id)
	_sync_routes()
	_scale_labels()

func _plate(entry: Dictionary, a: Dictionary) -> void:
	var plate: Node2D = entry.plate
	plate.position = (entry.node as Node2D).position + Vector2(0, 10)
	plate.visible = (entry.node as Node2D).visible
	var signature := hash([a.size, a.sizeHint, a.color, a.supplied, a.siegeRounds, a.generalId])
	if entry.sig == signature:
		return
	entry.sig = signature
	for c in plate.get_children():
		c.queue_free()
	var p := size_plate(str(int(a.size)) if a.units != null else str(SHORT_HINT.get(a.sizeHint, a.sizeHint)), Game.color_of(a.color), a.generalId != null, a.supplied == false, int(a.siegeRounds) > 0)
	plate.add_child(p)
	p.reset_size()
	p.position = Vector2(-roundf(p.size.x / 2.0), 0)

func size_plate(text: String, color: Color, general: bool, hungry: bool, siege: bool) -> PanelContainer:
	var style := UI.flat(color.darkened(0.45), Color("#F2E3B8"), 1, 1)
	style.content_margin_left = 3
	style.content_margin_right = 3
	style.content_margin_bottom = 1
	var p := PanelContainer.new()
	p.theme = UI.theme
	p.add_theme_stylebox_override("panel", style)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var row := UI.hbox(2)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if general:
		row.add_child(_plain_icon("general", "crown"))
	var l: Label = UI.label(text, "body", Color.WHITE)
	l.theme_type_variation = "BoldLabel"
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(l)
	if hungry:
		row.add_child(_plain_icon("hunger", "food"))
	if siege:
		row.add_child(_plain_icon("siege", "catapult"))
	p.add_child(row)
	return p

func _sync_routes() -> void:
	var list := []
	for a: Dictionary in Game.view.get("armies", []):
		if a.get("path") is Array and not (a.path as Array).is_empty():
			var full := [int(a.territoryId)] + (a.path as Array)
			list.append({"points": data.route_points(full), "color": Game.color_of(a.color), "attack": a.get("mode") == "attack", "eta": a.get("eta"), "planned": false})
	for o: Dictionary in Game.view.get("orders", []):
		if o.order.get("type") != "march" or not o.order.has("toTerritoryId"):
			continue
		var from := -1
		if o.order.get("armyId") != null:
			for a: Dictionary in Game.view.armies:
				if a.id == o.order.armyId:
					from = int(a.territoryId)
		elif o.order.get("fromTerritoryId") != null:
			from = int(o.order.fromTerritoryId)
		if from >= 0:
			list.append({"points": data.route_points(find_path(from, int(o.order.toTerritoryId))), "color": Game.color_of(Game.me().get("color")), "attack": o.order.get("mode") == "attack", "eta": null, "planned": true})
	routes.set_routes(list)

## Apenas para desenhar a seta de uma ordem ja aceita: caminho por estradas conhecidas (o servidor decide a rota real)
func find_path(from: int, to: int) -> Array:
	var prev := {from: from}
	var queue := [from]
	while not queue.is_empty():
		var t: int = queue.pop_front()
		if t == to:
			break
		for key: Vector2i in data.links:
			var n := key.y if key.x == t else (key.x if key.y == t else -1)
			if n >= 0 and not prev.has(n):
				prev[n] = t
				queue.append(n)
	if not prev.has(to):
		return [from, to]
	var out := [to]
	while out[0] != from:
		out.push_front(prev[out[0]])
	return out

func show_preview(path: Array, attack := true) -> void:
	if path.size() >= 2 and _shown_path != path:
		var box := Rect2(data.center_px(int(path[0])), Vector2.ZERO)
		for id in path:
			box = box.expand(data.center_px(int(id)))
		focus_px(box.get_center())
	_shown_path = path
	preview_route.set_routes([] if path.size() < 2 else [{"points": data.route_points(path), "color": UI.COLORS.gold, "attack": attack, "eta": null, "planned": true}])

# --- selecao e camera ------------------------------------------------------------------------------
func select(id: int) -> void:
	selected_id = id
	(_borders.material as ShaderMaterial).set_shader_parameter("selected_id", float(id) if id >= 0 else -5.0)

func _set_hover(id: int, army := "") -> void:
	if id == hover_id and army == _hover_army:
		return
	hover_id = id
	_hover_army = army
	(_borders.material as ShaderMaterial).set_shader_parameter("hover_id", float(id) if id >= 0 else -5.0)
	hover_changed.emit(id, army)

func focus(id: int, instant := false) -> void:
	if data.centers.has(id):
		focus_px(data.center_px(id), instant)

func focus_px(p: Vector2, instant := false) -> void:
	# centraliza na area livre entre os paineis
	var off := Vector2(insets.position.x - insets.size.x, insets.position.y - insets.size.y) * 0.5 / camera.zoom
	_target = p - off
	if instant:
		camera.position = _target
	_clamp_camera()

func _clamp_camera() -> void:
	if data.width == 0:
		return
	var view := get_viewport_rect().size / camera.zoom
	var m := data.size_px()
	var lo := Vector2(view.x * 0.5 - insets.position.x / camera.zoom.x - 32.0, view.y * 0.5 - insets.position.y / camera.zoom.y - 32.0)
	var hi := Vector2(m.x - view.x * 0.5 + insets.size.x / camera.zoom.x + 32.0, m.y - view.y * 0.5 + insets.size.y / camera.zoom.y + 32.0)
	for axis in 2:
		if lo[axis] > hi[axis]:
			_target[axis] = (lo[axis] + hi[axis]) * 0.5
		else:
			_target[axis] = clampf(_target[axis], lo[axis], hi[axis])

func set_zoom_level(level: int, at := Vector2(-1, -1), instant := false) -> void:
	level = clampi(level, 1, 3)
	if level == zoom_level and not instant:
		return
	zoom_level = level
	var center := get_viewport_rect().size * 0.5
	if at.x < 0:
		at = center
	var world := camera.position + (at - center) / camera.zoom
	var z := Vector2(level, level)
	var new_pos := world - (at - center) / z
	if _zoom_tween:
		_zoom_tween.kill()
	if instant:
		camera.zoom = z
		_target = new_pos
		_clamp_camera()
		camera.position = _target
		_scale_labels()
		camera_changed.emit()
		return
	var from := camera.zoom
	_zoom_tween = create_tween()
	_zoom_tween.tween_method(func(k: float) -> void:
		camera.zoom = from.lerp(z, k)
		camera.position = world - (at - center) / camera.zoom
		_target = camera.position
		_scale_labels()
		camera_changed.emit(), 0.0, 1.0, 0.16)
	_zoom_tween.tween_callback(_clamp_camera)

func world_at(screen: Vector2) -> Vector2:
	return camera.position + (screen - get_viewport_rect().size * 0.5) / camera.zoom

func screen_at(world: Vector2) -> Vector2:
	return (world - camera.position) * camera.zoom + get_viewport_rect().size * 0.5

func territory_at_screen(screen: Vector2) -> int:
	return data.territory_at(Vector2i((world_at(screen) / 16.0).floor()))

func army_at_screen(screen: Vector2) -> String:
	var w := world_at(screen)
	for id in _armies:
		var n: Node2D = _armies[id].node
		if n.visible and Rect2(n.position - Vector2(20, 24), Vector2(40, 42)).has_point(w):
			return id
	return ""

func view_rect() -> Rect2:
	var s := get_viewport_rect().size / camera.zoom
	return Rect2(camera.position - s * 0.5, s)

func _unhandled_input(event: InputEvent) -> void:
	if not input_enabled:
		return
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed:
			set_zoom_level(zoom_level + 1, event.position)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			set_zoom_level(zoom_level - 1, event.position)
		elif event.button_index in [MOUSE_BUTTON_LEFT, MOUSE_BUTTON_MIDDLE, MOUSE_BUTTON_RIGHT]:
			if event.pressed:
				if playing:
					skip()
				_drag = true
				_moved = false
				_drag_from = event.position
				if event.double_click and event.button_index == MOUSE_BUTTON_LEFT:
					var t := territory_at_screen(event.position)
					if t >= 0:
						focus(t)
			else:
				_drag = false
				if not _moved and event.button_index == MOUSE_BUTTON_LEFT and not playing:
					_click(event.position)
	elif event is InputEventMouseMotion:
		if _drag:
			if not _moved and event.position.distance_to(_drag_from) > 4.0:
				_moved = true
			if _moved:
				camera.position -= event.relative / camera.zoom
				_target = camera.position
				_clamp_camera()
				camera.position = _target
				camera_changed.emit()
		else:
			_hover(event.position)

func _hover(at: Vector2) -> void:
	var army := army_at_screen(at)
	var t := territory_at_screen(at)
	_set_hover(t if data.centers.has(t) else -1, army)

func clear_hover() -> void:
	_set_hover(-1, "")

func _click(at: Vector2) -> void:
	var army := army_at_screen(at)
	if army != "":
		army_clicked.emit(army)
		return
	var t := territory_at_screen(at)
	territory_clicked.emit(t if data.centers.has(t) else -1)

func _process(delta: float) -> void:
	var dir := Vector2.ZERO
	var focus_owner := get_viewport().gui_get_focus_owner()
	if input_enabled and not (focus_owner is LineEdit or focus_owner is TextEdit or focus_owner is Slider or focus_owner is SpinBox) and not UI.has_modal():
		if Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT): dir.x -= 1
		if Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT): dir.x += 1
		if Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP): dir.y -= 1
		if Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN): dir.y += 1
		if edge_scroll and get_window().has_focus():
			var m := get_viewport().get_mouse_position()
			var v := get_viewport_rect().size
			if m.x < 3: dir.x -= 1
			if m.x > v.x - 4: dir.x += 1
			if m.y < 3: dir.y -= 1
			if m.y > v.y - 4: dir.y += 1
	if dir != Vector2.ZERO:
		_target += dir.normalized() * 620.0 * delta / camera.zoom.x
		_clamp_camera()
		camera.position = _target
		camera_changed.emit()
	elif not _drag and camera.position.distance_squared_to(_target) > 0.2:
		camera.position = camera.position.lerp(_target, minf(1.0, delta * 9.0))
		camera_changed.emit()
	_anim_t += delta
	if _anim_t > 0.22:
		_anim_t = 0.0
		_step += 1
		for id in _settlements:
			_settlements[id].tick(_step)
	if _weather.visible:
		var wm: ShaderMaterial = _weather.material
		wm.set_shader_parameter("view_size", get_viewport_rect().size)
		wm.set_shader_parameter("camera", (camera.position * camera.zoom).floor())
		if Game.view.get("weather") == "storm" and not Settings.get_value("reduce_flashes"):
			if randf() < delta * 0.09:
				_flash = 0.55
				Sfx.play("thunder")
			_flash = maxf(0.0, _flash - delta * 2.4)
			wm.set_shader_parameter("flash", _flash)

# --- marchas do relatorio --------------------------------------------------------------------------
func skip() -> void:
	_skip = true

## Reproduz todas as marchas ao mesmo tempo e depois os choques. Aguarde 'march_finished'.
func play_report(report: Dictionary) -> void:
	var movers := []
	for m: Dictionary in report.get("marches", []):
		var pts := data.route_points(m.path)
		if pts.size() < 2 and str(m.outcome) == "marching":
			continue
		if pts.is_empty():
			continue
		var n := ArmyNode.new()
		_ysort.add_child(n)
		n.setup({"id": m.armyId, "color": m.color, "size": m.size, "lead": m.lead})
		n.position = pts[0] + Vector2(0, 14)
		var plate := size_plate(str(m.name), Game.color_of(m.color), false, false, false)
		_labels.add_child(plate)
		var length := 0.0
		for i in range(1, pts.size()):
			length += pts[i].distance_to(pts[i - 1])
		movers.append({"node": n, "pts": pts, "length": length, "march": m, "plate": plate})
		_hidden_armies[str(m.armyId)] = true
	var battles: Array = report.get("battles", [])
	if movers.is_empty() and battles.is_empty():
		march_finished.emit()
		return
	playing = true
	_skip = false
	_sync_armies()
	battles = battles.filter(func(b: Dictionary) -> bool: return data.centers.has(int(b.territoryId)))
	battles.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.involved and not b.involved)
	# quem termina no mesmo lugar para lado a lado, com as plaquinhas em linhas diferentes
	var arrivals := {}
	for mv: Dictionary in movers:
		var end := int(mv.march.path[-1])
		mv["slot"] = int(arrivals.get(end, 0))
		arrivals[end] = mv.slot + 1
		if _label_nodes.has(end):
			_label_nodes[end].visible = false
	var star := _star(movers, battles)
	if not star.is_empty():
		focus_px(star.pts[0])
	Sfx.play("horn")
	Sfx.play("march")
	var duration := 3.6
	var t := 0.0
	var next_step := 0.0
	while t < duration and not _skip and not movers.is_empty():
		await get_tree().process_frame
		t += get_process_delta_time()
		if t > next_step:
			next_step += 0.8
			Sfx.play("step")
		for mv in movers:
			_advance(mv, smoothstep(0.0, 1.0, minf(1.0, t / duration)))
		if not star.is_empty():
			focus_px((star.node as Node2D).position)
	for mv in movers:
		_advance(mv, 1.0)
		(mv.node as ArmyNode).walk(false)
	var icons: Array[Node] = []
	for b: Dictionary in battles:
		icons.append(_clash(data.center_px(int(b.territoryId)) + Vector2(0, -4)))
	# a camera visita os choques que me envolvem (no maximo tres), ou o primeiro que avistei
	var mine: Array = battles.filter(func(b: Dictionary) -> bool: return b.involved).slice(0, 3)
	for b: Dictionary in (mine if not mine.is_empty() else battles.slice(0, 1)):
		if _skip:
			break
		focus(int(b.territoryId))
		Sfx.play("sword")
		Sfx.play("shield")
		for mv in movers:
			if mv.march.outcome in ["battle", "destroyed", "retreated"]:
				(mv.node as ArmyNode).act("attack")
		await _wait(1.3)
	for mv in movers:
		if mv.march.outcome == "destroyed":
			(mv.node as ArmyNode).act("death")
			create_tween().tween_property(mv.node, "modulate:a", 0.0, 0.9)
		elif mv.march.outcome == "retreated":
			(mv.node as ArmyNode).act("walk")
	if not _skip and movers.any(func(mv: Dictionary) -> bool: return mv.march.outcome in ["destroyed", "retreated"]):
		await _wait(0.8)
	for mv in movers:
		mv.node.queue_free()
		mv.plate.queue_free()
	for i in icons:
		i.queue_free()
	_hidden_armies.clear()
	for id in _label_nodes:
		_label_nodes[id].visible = true
	playing = false
	_sync_armies()
	march_finished.emit()

## Marcha que a camera acompanha: a que chega ao meu primeiro choque; senao a minha maior; senao a maior avistada
func _star(movers: Array, battles: Array) -> Dictionary:
	var best := {}
	var score := -INF
	var me := str(Game.me().get("id", ""))
	for mv: Dictionary in movers:
		var s := float(mv.march.size) + (10000.0 if str(mv.march.ownerId) == me else 0.0) + minf(mv.length, 400.0)
		if not battles.is_empty() and (mv.march.path as Array).any(func(t: Variant) -> bool: return int(t) == int(battles[0].territoryId)):
			s += 50000.0 if battles[0].involved else 5000.0
		if s > score:
			score = s
			best = mv
	return best

func _wait(seconds: float) -> void:
	var t := 0.0
	while t < seconds and not _skip:
		await get_tree().process_frame
		t += get_process_delta_time()

func _advance(mv: Dictionary, k: float) -> void:
	var want: float = mv.length * k
	var pts: PackedVector2Array = mv.pts
	var node: ArmyNode = mv.node
	var pos := pts[0]
	var dir := Vector2.ZERO
	for i in range(1, pts.size()):
		var d := pts[i].distance_to(pts[i - 1])
		if want <= d or i == pts.size() - 1:
			pos = pts[i - 1].lerp(pts[i], clampf(want / maxf(d, 0.01), 0.0, 1.0))
			dir = pts[mini(i + 2, pts.size() - 1)] - pts[maxi(0, i - 2)]
			break
		want -= d
	# na chegada para um pouco antes do castelo, para o choque ser visivel
	var slot := int(mv.get("slot", 0))
	var side := float((slot + 1) / 2) * (44.0 if slot % 2 == 1 else -44.0) * k
	node.position = (pos + Vector2(side, 14 + 14.0 * k)).round()
	node.walk(k < 1.0, dir)
	var plate: Control = mv.plate
	plate.scale = Vector2.ONE / camera.zoom
	plate.position = node.position + Vector2(-plate.size.x * 0.5, slot * 15.0) / camera.zoom + Vector2(0, 13)

func _clash(p: Vector2) -> Node2D:
	var n := Node2D.new()
	n.position = p
	var s := Sprite2D.new()
	s.texture = Art.icon(Kit.ic("clash"))
	var big := Vector2.ONE * (3.0 / camera.zoom.x)
	s.scale = big
	n.add_child(s)
	_fx.add_child(n)
	var tw := n.create_tween().set_loops()
	tw.tween_property(s, "scale", big * 1.25, 0.22).set_trans(Tween.TRANS_BACK)
	tw.tween_property(s, "scale", big, 0.22)
	for i in 3:
		var fx: AnimatedSprite2D = Art.sprite("effects", ["spark", "dust", "impact"][i], Color.WHITE, "default")
		fx.position = Vector2([-12, 12, 0][i], [6, 8, -8][i])
		n.add_child(fx)
	return n
