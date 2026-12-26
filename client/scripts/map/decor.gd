extends RefCounted
## Espalha arvores, montanhas, rochas e animais de forma deterministica e entrega faixas ordenaveis por Y.
const MapData := preload("res://scripts/map/map_data.gd")
const CHUNK := 16
const DENSITY := {0: 0.012, 1: 0.10, 2: 0.86, 3: 0.42, 4: 0.34, 5: 0.10, 6: 0.26}

class Strip extends Node2D:
	var items: Array = []
	func _draw() -> void:
		for it in items:
			draw_texture_rect_region(it[0], it[1], it[2], Color.WHITE, false, true)

var _parent: Node2D
var _strips: Array[Node2D] = []
var _by_biome := {}
var _signature := 0
var _animated: Array[Node2D] = []

func _init(parent: Node2D) -> void:
	_parent = parent
	for id in Art.manifest.decor:
		var e: Dictionary = Art.manifest.decor[id]
		if not ResourceLoader.exists(str(e.get("file", ""))):
			continue
		for b in e.get("biomes", []):
			var i := MapData.BIOMES.find(b)
			if not _by_biome.has(i):
				_by_biome[i] = {"small": [], "big": [], "small_w": 0.0, "big_w": 0.0}
			var kind := "big" if int(e.w) >= 40 else "small"
			var weight := float(e.get("weight", 1))
			_by_biome[i][kind].append([e, weight, id])
			_by_biome[i][kind + "_w"] += weight

func rebuild(d: MapData, reserved: Dictionary) -> void:
	var signature := hash([d.biome, d.roads.keys(), reserved.keys()])
	if signature == _signature:
		return
	_signature = signature
	for s in _strips:
		s.queue_free()
	for s in _animated:
		s.queue_free()
	_strips.clear()
	_animated.clear()
	var noise := FastNoiseLite.new()
	noise.seed = 77
	noise.frequency = 0.09
	var used := reserved.duplicate()
	var rows := {}
	# 1) pecas grandes (picos), agrupadas onde o ruido e alto
	for y in d.height:
		for x in d.width:
			var c := Vector2i(x, y)
			var b := d.biome_at(c)
			if not _by_biome.has(b) or _by_biome[b].big.is_empty() or used.has(c) or d.roads.has(d.index(c)) or d.rivers.has(d.index(c)):
				continue
			var chance := (0.62 + noise.get_noise_2d(x, y) * 0.5) if b == 3 else (0.05 if b == 2 else 0.012)
			if MapData.rand01(x, y, 5) > chance:
				continue
			var fits := true
			for dx in range(-1, 2):
				for dy in range(-1, 1):
					var n := c + Vector2i(dx, dy)
					if used.has(n) or d.roads.has(d.index(n)) or d.biome_at(n) != b:
						fits = false
			if not fits:
				continue
			_place(rows, c, _pick(_by_biome[b].big, _by_biome[b].big_w, MapData.rand01(x, y, 6)), 3)
			used[c] = true
			used[c + Vector2i(1, 0)] = true
			if b != 3 or MapData.rand01(x, y, 9) > 0.45:
				used[c + Vector2i(-1, 0)] = true
	# 2) pecas pequenas
	for y in d.height:
		for x in d.width:
			var c := Vector2i(x, y)
			var b := d.biome_at(c)
			var i := d.index(c)
			if not DENSITY.has(b) or not _by_biome.has(b) or used.has(c) or d.roads.has(i) or d.rivers.has(i) or _by_biome[b].small.is_empty():
				continue
			var density := float(DENSITY[b]) * clampf(1.0 + noise.get_noise_2d(x * 1.4, y * 1.4) * 1.1, 0.35, 1.7)
			var tries := 2 if b == 2 else 1
			for k in tries:
				if MapData.rand01(x, y, 21 + k) < density * (1.0 if k == 0 else 0.55):
					_place(rows, c, _pick(_by_biome[b].small, _by_biome[b].small_w, MapData.rand01(x, y, 31 + k)), 6, k)
	for key: Vector2i in rows:
		var s := Strip.new()
		s.position = Vector2(0, key.y * 8 + 7)
		var items: Array = rows[key]
		items.sort_custom(func(p: Array, q: Array) -> bool: return p[3] < q[3])
		for it: Array in items:
			it[1].position.y -= s.position.y
		s.items = items
		_parent.add_child(s)
		_strips.append(s)

func _pick(list: Array, total: float, r: float) -> Array:
	var acc := r * total
	for e in list:
		acc -= e[1]
		if acc <= 0.0:
			return e
	return list[-1]

func _place(rows: Dictionary, c: Vector2i, entry: Array, jitter: int, salt := 0) -> void:
	var e: Dictionary = entry[0]
	var foot := Vector2(e.foot[0], e.foot[1])
	var p := Vector2(c * 16) + Vector2(8, 11)
	p.x += MapData.hash2(c.x, c.y, 41 + salt) % (jitter * 2 + 1) - jitter
	p.y += MapData.hash2(c.x, c.y, 51 + salt) % 9 - 4
	if int(e.get("frames", 1)) > 1:
		var s := AnimatedSprite2D.new()
		s.sprite_frames = _frames(e)
		s.centered = false
		s.offset = -foot
		s.position = p
		s.play("default")
		s.speed_scale = 0.8 + 0.4 * MapData.rand01(c.x, c.y, 61)
		_parent.add_child(s)
		_animated.append(s)
		return
	var key := Vector2i(c.x / CHUNK, int(p.y) / 8)
	if not rows.has(key):
		rows[key] = []
	rows[key].append([Art.texture(e.file), Rect2(p - foot, Vector2(e.w, e.h)), Rect2(e.x, e.y, e.w, e.h), p.y])

func _frames(e: Dictionary) -> SpriteFrames:
	if not e.has("_sf"):
		var sf := SpriteFrames.new()
		sf.set_animation_speed("default", float(e.get("fps", 4)))
		for i in int(e.frames):
			sf.add_frame("default", Art.region(e.file, Rect2(float(e.x) + i * float(e.w), e.y, e.w, e.h)))
		e["_sf"] = sf
	return e._sf
