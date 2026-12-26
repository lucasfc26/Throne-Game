extends RefCounted
## Leitura barata de Game.map/Game.view por ladrilho. Nada aqui altera regras: apenas indexa o que o servidor enviou.
const TILE := 16
const BIOMES := ["water", "plains", "forest", "mountains", "swamp", "desert", "snow"]
const DIRS: Array[Vector2i] = [Vector2i(0, -1), Vector2i(1, 0), Vector2i(0, 1), Vector2i(-1, 0)]
const DIAGONALS: Array[Vector2i] = [Vector2i(1, -1), Vector2i(1, 1), Vector2i(-1, 1), Vector2i(-1, -1)]
## Quem avanca sobre quem nas transicoes (maior vence)
const PRIORITY := {-1: -1, 0: 0, 5: 1, 1: 2, 4: 3, 2: 4, 3: 5, 6: 6}

var width := 0
var height := 0
var biome := PackedInt32Array()
var territory := PackedInt32Array()
var rivers := {}
var links := {}
var roads := {}
var bridges := {}
var tiles_of := {}
var centers := {}
var vis := {}

func load_map(map: Dictionary) -> void:
	width = int(map.get("width", 0))
	height = int(map.get("height", 0))
	biome = PackedInt32Array(map.get("biome", []))
	territory = PackedInt32Array(map.get("territory", []))
	rivers.clear()
	for r in map.get("rivers", []):
		rivers[int(r)] = true
	links.clear()
	for l in map.get("links", []):
		links[_key(int(l.a), int(l.b))] = l
	tiles_of.clear()
	for i in territory.size():
		var t := territory[i]
		if t < 0:
			continue
		if not tiles_of.has(t):
			tiles_of[t] = PackedInt32Array()
		tiles_of[t].append(i)

func load_view(view: Dictionary) -> void:
	centers.clear()
	vis.clear()
	for t in view.get("territories", []):
		centers[int(t.id)] = Vector2i(int(t.center[0]), int(t.center[1]))
		vis[int(t.id)] = str(t.vis)
	_build_roads()

func _build_roads() -> void:
	roads.clear()
	bridges.clear()
	for key in links:
		var l: Dictionary = links[key]
		if vis.get(int(l.a), "unknown") == "unknown" or vis.get(int(l.b), "unknown") == "unknown":
			continue
		var cells := link_cells(l)
		for i in cells.size():
			var c := index(cells[i])
			if c < 0 or biome[c] <= 0:
				continue
			var mask := int(roads.get(c, 0))
			for j in [i - 1, i + 1]:
				if j >= 0 and j < cells.size():
					mask |= _mask_to(cells[j] - cells[i])
			roads[c] = mask
			if rivers.has(c):
				bridges[c] = mask

func _mask_to(d: Vector2i) -> int:
	return 1 << maxi(0, DIRS.find(d)) if DIRS.has(d) else 0

## Ladrilhos do caminho, sempre ligados pelos lados
func link_cells(l: Dictionary) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	for p in l.get("path", []):
		var c := Vector2i(int(p) % width, int(p) / width) if not p is Array else Vector2i(int(p[0]), int(p[1]))
		if not out.is_empty():
			var last := out[-1]
			while absi(c.x - last.x) + absi(c.y - last.y) > 1:
				last += Vector2i(signi(c.x - last.x), 0) if absi(c.x - last.x) >= absi(c.y - last.y) else Vector2i(0, signi(c.y - last.y))
				out.append(last)
			if last == c:
				continue
		out.append(c)
	return out

func _key(a: int, b: int) -> Vector2i:
	return Vector2i(mini(a, b), maxi(a, b))

## Pontos em pixels percorrendo uma sequencia de territorios pelas estradas
func route_points(path: Array) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in path.size():
		var id := int(path[i])
		if i == 0:
			if centers.has(id):
				pts.append(center_px(id))
			continue
		var prev := int(path[i - 1])
		var l: Dictionary = links.get(_key(prev, id), {})
		if not l.is_empty():
			var cells := link_cells(l)
			if int(l.a) != prev:
				cells.reverse()
			for c in cells:
				pts.append(cell_px(c))
		elif centers.has(id):
			pts.append(center_px(id))
	return pts

func index(c: Vector2i) -> int:
	return c.y * width + c.x if c.x >= 0 and c.y >= 0 and c.x < width and c.y < height else -1

func biome_at(c: Vector2i) -> int:
	var i := index(c)
	return biome[i] if i >= 0 else -1

func territory_at(c: Vector2i) -> int:
	var i := index(c)
	return territory[i] if i >= 0 else -1

func cell_px(c: Vector2i) -> Vector2:
	return Vector2(c * TILE) + Vector2(TILE, TILE) * 0.5

func center_px(id: int) -> Vector2:
	return cell_px(centers.get(id, Vector2i.ZERO))

func size_px() -> Vector2:
	return Vector2(width, height) * TILE

static func hash2(x: int, y: int, salt := 0) -> int:
	var h := (x * 374761393 + y * 668265263 + salt * 1442695041) & 0x7fffffff
	h = ((h ^ (h >> 13)) * 1274126177) & 0x7fffffff
	return h ^ (h >> 16)

static func rand01(x: int, y: int, salt := 0) -> float:
	return float(hash2(x, y, salt) % 100003) / 100003.0
