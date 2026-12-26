extends Node2D
## Solo do mundo em TileMapLayers: base, transicoes por prioridade, margens, rios, estradas, pontes e nevoa.
## So as celulas que mudaram (e as vizinhas) sao regravadas quando chega um mapa novo.
const MapData := preload("res://scripts/map/map_data.gd")
const FALLBACK := ["#345D83", "#6C9150", "#386041", "#6C7077", "#48573B", "#BC9A62", "#D3E0E8"]
const FOG_MARGIN := 26

var data: MapData
var fog: TileMapLayer                    # adicionada pelo mapa acima das entidades
var fog_edge: TileMapLayer
var _set: TileSet
var _src := {}
var _base: TileMapLayer
var _over: Array[TileMapLayer] = []
var _river: TileMapLayer
var _road: TileMapLayer
var _bridge: TileMapLayer
var _old_biome := PackedInt32Array()
var _old_roads := {}
var _size := Vector2i.ZERO

func _init() -> void:
	_set = TileSet.new()
	_set.tile_size = Vector2i(16, 16)
	_base = _layer("Base")
	_river = _layer("Rios", 3)
	_road = _layer("Estradas", 4)
	_bridge = _layer("Pontes", 5)
	fog = TileMapLayer.new()
	fog.tile_set = _set
	fog_edge = TileMapLayer.new()
	fog_edge.tile_set = _set

func _layer(n: String, z := 0) -> TileMapLayer:
	var l := TileMapLayer.new()
	l.name = n
	l.tile_set = _set
	l.z_index = z
	l.collision_enabled = false
	l.navigation_enabled = false
	add_child(l)
	return l

func _ready() -> void:
	_source("terrain", 8, 7)
	_source("edges", 20, 7)
	_source("shore", 20, 1)
	_source("river", 16, 4)
	_source("road", 16, 1)
	_source("bridge", 2, 1)
	_source("fog", 8, 1)
	_source("fog_edge", 20, 1)
	_source("edges_b", 20, 7)
	_source("deep_edge", 20, 1)
	_large_water()

## Agua desenhada em blocos de 64x64 (4x4 ladrilhos, 4 quadros): quebra a repeticao em mares grandes
func _large_water() -> void:
	var e: Dictionary = Art.manifest.terrain.get("water_large", {})
	if e.is_empty() or not ResourceLoader.exists(str(e.file)):
		return
	var s := TileSetAtlasSource.new()
	s.texture = load(e.file)
	s.texture_region_size = Vector2i(16, 16)
	for y in 8:
		for x in 4:
			var c := Vector2i(x, y)
			s.create_tile(c)
			s.set_tile_animation_separation(c, Vector2i(3, 0))
			s.set_tile_animation_frames_count(c, 4)
			s.set_tile_animation_speed(c, 3.0)
	_src["water_large"] = _set.add_source(s)

func _source(id: String, cols: int, rows: int) -> void:
	var path := "res://assets/tiles/%s.png" % id
	for key in Art.manifest.terrain:
		var e: Variant = Art.manifest.terrain[key]
		if e is Dictionary and str(e.get("file", "")).ends_with("/%s.png" % id):
			path = e.file
	var tex: Texture2D
	if ResourceLoader.exists(path):
		tex = load(path)
	else:
		tex = _fallback(id, cols, rows)
	cols = mini(cols, tex.get_width() / 16)
	rows = mini(rows, tex.get_height() / 16)
	var s := TileSetAtlasSource.new()
	s.texture = tex
	s.texture_region_size = Vector2i(16, 16)
	for y in rows:
		for x in cols:
			if id == "terrain" and y == 0:
				if x % 4 == 0:
					s.create_tile(Vector2i(x, 0))
					_animate(s, Vector2i(x, 0), 0, 3.0)
				continue
			if id == "river":
				if y == 0:
					s.create_tile(Vector2i(x, 0))
					if rows >= 4:
						_animate(s, Vector2i(x, 0), 1, 5.0)
				continue
			s.create_tile(Vector2i(x, y))
	_src[id] = _set.add_source(s)

func _animate(s: TileSetAtlasSource, c: Vector2i, columns: int, fps: float) -> void:
	s.set_tile_animation_columns(c, columns)
	s.set_tile_animation_frames_count(c, 4)
	s.set_tile_animation_speed(c, fps)

func _fallback(id: String, cols: int, rows: int) -> Texture2D:
	var img := Image.create(cols * 16, rows * 16, false, Image.FORMAT_RGBA8)
	for y in rows:
		for x in cols:
			var r := Rect2i(x * 16, y * 16, 16, 16)
			match id:
				"terrain": img.fill_rect(r, Color(FALLBACK[y]).lightened(0.02 * (x % 4)))
				"river": img.fill_rect(r.grow(-4), Color("#4B7FA3"))
				"road": img.fill_rect(r.grow(-5), Color("#B29168"))
				"bridge": img.fill_rect(r.grow(-3), Color("#8A6240"))
				"fog": img.fill_rect(r, Color("#C9A978").darkened(0.02 * (x % 3)))
	return ImageTexture.create_from_image(img)

func rebuild(d: MapData) -> void:
	data = d
	var full := _size != Vector2i(d.width, d.height)
	if full:
		_size = Vector2i(d.width, d.height)
		_old_biome = PackedInt32Array()
		for l: TileMapLayer in [_base, _river, _road, _bridge, fog, fog_edge] + _over:
			l.clear()
		_fog_frame()
	var dirty := {}
	for i in d.biome.size():
		if full:
			dirty[Vector2i(i % d.width, i / d.width)] = true
		elif _old_biome[i] != d.biome[i]:
			var c := Vector2i(i % d.width, i / d.width)
			for y in range(-3, 4):
				for x in range(-3, 4):
					var n := c + Vector2i(x, y)
					if d.index(n) >= 0:
						dirty[n] = true
	for c: Vector2i in dirty:
		_cell(c)
	_old_biome = d.biome.duplicate()
	_roads()

func _cell(c: Vector2i) -> void:
	var b := data.biome_at(c)
	var h := MapData.hash2(c.x, c.y, 11)
	if b < 0:
		_base.erase_cell(c)
		_river.erase_cell(c)
		_stack(c, [])
		fog.set_cell(c, _src.fog, Vector2i(h % 8, 0))
		fog_edge.erase_cell(c)
		return
	fog.erase_cell(c)
	if b == 0:
		var deep := _deep(c)
		if _src.has("water_large"):
			_base.set_cell(c, _src.water_large, Vector2i(c.x % 4, c.y % 4 + (4 if deep else 0)))
		else:
			_base.set_cell(c, _src.terrain, Vector2i(4 if deep else 0, 0))
	else:
		# variacoes 0-3 comuns, 4-7 mais raras (flores, pedras)
		var v := h % 4 if h % 23 > 3 else 4 + h % 4
		_base.set_cell(c, _src.terrain, Vector2i(v, b))
	var overlays: Array = []
	var fog_mask := 0
	var by_biome := {}
	for i in 4:
		var n := data.biome_at(c + MapData.DIRS[i])
		if n < 0:
			if data.index(c + MapData.DIRS[i]) >= 0:
				fog_mask |= 1 << i
		elif n != b and MapData.PRIORITY[n] > MapData.PRIORITY[b]:
			by_biome[n] = int(by_biome.get(n, 0)) | (1 << i)
	var corners := {}
	for i in 4:
		var n := data.biome_at(c + MapData.DIAGONALS[i])
		if n > 0 and n != b and MapData.PRIORITY[n] > MapData.PRIORITY[b]:
			# lados que tocam a diagonal: NE=N,E  SE=E,S  SW=S,W  NW=W,N
			var sides := (1 << i) | (1 << ((i + 1) % 4))
			if int(by_biome.get(n, 0)) & sides == 0:
				corners[n] = corners.get(n, []) + [16 + i]
	var order: Array = by_biome.keys()
	for n in corners:
		if not order.has(n):
			order.append(n)
	order.sort_custom(func(x: int, y: int) -> bool: return MapData.PRIORITY[x] < MapData.PRIORITY[y])
	if b == 0 and Art.manifest.terrain.has("deep_edge") and not _deep(c):
		var deep_mask := 0
		for i in 4:
			if data.biome_at(c + MapData.DIRS[i]) == 0 and _deep(c + MapData.DIRS[i]):
				deep_mask |= 1 << i
		if deep_mask > 0:
			overlays.append([_src.deep_edge, Vector2i(deep_mask, 0)])
		for i in 4:
			if deep_mask & ((1 << i) | (1 << ((i + 1) % 4))) == 0 and data.biome_at(c + MapData.DIAGONALS[i]) == 0 and _deep(c + MapData.DIAGONALS[i]):
				overlays.append([_src.deep_edge, Vector2i(16 + i, 0)])
	if b == 0 and not order.is_empty():
		var mask := 0
		var shore_corners := {}
		for n in order:
			mask |= int(by_biome.get(n, 0))
		if mask > 0:
			overlays.append([_src.shore, Vector2i(mask, 0)])
		for n in corners:
			for col: int in corners[n]:
				var i := col - 16
				if mask & ((1 << i) | (1 << ((i + 1) % 4))) == 0:
					shore_corners[col] = true
		for col in shore_corners:
			overlays.append([_src.shore, Vector2i(col, 0)])
	var fringe: int = _src.edges if h % 2 == 0 or not Art.manifest.terrain.has("edges_b") else _src.edges_b
	for n: int in order:
		if by_biome.has(n):
			overlays.append([fringe, Vector2i(by_biome[n], n)])
		for col in corners.get(n, []):
			overlays.append([fringe, Vector2i(col, n)])
	_stack(c, overlays)
	if data.rivers.has(data.index(c)) and b != 0:
		var m := 0
		for i in 4:
			var n := c + MapData.DIRS[i]
			if data.rivers.has(data.index(n)) or data.biome_at(n) == 0:
				m |= 1 << i
		_river.set_cell(c, _src.river, Vector2i(m, 0))
	else:
		_river.erase_cell(c)
	if fog_mask > 0:
		fog_edge.set_cell(c, _src.fog_edge, Vector2i(fog_mask, 0))
	else:
		fog_edge.erase_cell(c)
		for i in 4:
			var n := c + MapData.DIAGONALS[i]
			if data.index(n) >= 0 and data.biome_at(n) < 0:
				fog_edge.set_cell(c, _src.fog_edge, Vector2i(16 + i, 0))
				break

func _deep(c: Vector2i) -> bool:
	for y in range(-2, 3):
		for x in range(-2, 3):
			if data.biome_at(c + Vector2i(x, y)) > 0:
				return false
	return true

func _stack(c: Vector2i, overlays: Array) -> void:
	while _over.size() < overlays.size():
		_over.append(_layer("Transicao%d" % _over.size(), 1))
	for i in _over.size():
		if i < overlays.size():
			_over[i].set_cell(c, overlays[i][0], overlays[i][1])
		else:
			_over[i].erase_cell(c)

func _roads() -> void:
	if _old_roads == data.roads:
		return
	_road.clear()
	_bridge.clear()
	for i: int in data.roads:
		var c := Vector2i(i % data.width, i / data.width)
		var m: int = data.roads[i]
		if data.bridges.has(i):
			_bridge.set_cell(c, _src.bridge, Vector2i(0 if m & 10 else 1, 0))
		else:
			_road.set_cell(c, _src.road, Vector2i(m, 0))
	_old_roads = data.roads.duplicate()

## Pergaminho em volta do mundo, para a camera nunca mostrar vazio
func _fog_frame() -> void:
	for y in range(-FOG_MARGIN, data.height + FOG_MARGIN):
		for x in range(-FOG_MARGIN, data.width + FOG_MARGIN):
			if x < 0 or y < 0 or x >= data.width or y >= data.height:
				fog.set_cell(Vector2i(x, y), _src.fog, Vector2i(MapData.hash2(x, y, 11) % 8, 0))
