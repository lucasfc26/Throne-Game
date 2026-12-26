extends RefCounted
## Monta a fortaleza a partir das pecas frontais de fort.json, cisalhadas para acompanhar a muralha diagonal.
const Layout := preload("res://scripts/battle/battle_layout.gd")
const Data := preload("res://scripts/battle/battle_data.gd")
const Choreo := preload("res://scripts/battle/battle_choreo.gd")
const STRIP := 16

var data: Data
var map: Layout
var choreo: Choreo
var root: Node2D
var strips: Array[Dictionary] = []
var gate_strips: Array[Dictionary] = []
var south: Array[Dictionary] = []
var castle: Sprite2D
var castle_tex: Array = []
## Por estado de dano: altura do topo visivel do castelo em cada coluna de pixels.
var _castle_tops: Array[PackedFloat32Array] = []
var _castle_dmg := 0
var _castle_sink := 0.0
var buildings: Array[Dictionary] = []
var flags: Array[Dictionary] = []
var rubble: Array[Sprite2D] = []
var tint: ShaderMaterial
var _images := {}
var _shears := {}

func _init(d: Data, m: Layout, c: Choreo, parent: Node2D, team: ShaderMaterial) -> void:
	data = d
	map = m
	choreo = c
	root = parent
	tint = team
	if not map.fort:
		return
	if map.walls:
		_build_walls()
	_build_city()

func _level() -> int:
	return clampi(int(data.fort.get("wallLevel", 1)), 1, 4)

## Recorte de uma peca em (coluna, linha) como Image, ou null se ainda nao existe arte.
func cell(id: String, col := 0, row := 0) -> Image:
	var e: Dictionary = Art.manifest.get("fort", {}).get(id, {})
	if e.is_empty():
		return null
	var path: String = e.file
	if not _images.has(path):
		var tex := Art.texture(path)
		var img := tex.get_image()
		if img == null or img.is_empty():
			return null
		if img.is_compressed():
			img.decompress()
		img.convert(Image.FORMAT_RGBA8)
		_images[path] = img
	var w := int(e.w)
	var h := int(e.h)
	return (_images[path] as Image).get_region(Rect2i(int(e.get("x", 0)) + col * w, int(e.get("y", 0)) + row * h, w, h))

func tile(kind: String, col: int, row: int) -> Image:
	var img := cell(kind, col, row)
	return img if img != null else _fallback(kind, col, row)

## Desloca cada coluna 1 px para baixo a cada 2 px: a fachada passa a seguir a diagonal da muralha.
func shear(img: Image, from: int, width: int) -> ImageTexture:
	var h := img.get_height()
	var out := Image.create(width, h + width / 2, false, Image.FORMAT_RGBA8)
	for x in width:
		out.blit_rect(img, Rect2i((from + x) % img.get_width(), 0, 1, h), Vector2i(x, x / 2))
	# a face oblíqua recebe menos luz
	return ImageTexture.create_from_image(out)

func _strip_tex(kind: String, col: int, row: int, part: int) -> ImageTexture:
	var key := "%s|%d|%d|%d" % [kind, col, row, part]
	if not _shears.has(key):
		_shears[key] = shear(tile(kind, col, row), part * STRIP, STRIP)
	return _shears[key]

func _sprite(tex: Texture2D, pos: Vector2, offset: Vector2) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = tex
	s.centered = false
	s.position = pos
	s.offset = offset
	s.material = tint
	root.add_child(s)
	return s

func _build_walls() -> void:
	var lv := _level() - 1
	var count := int((map.CORNER_Y - map.FAR_Y) / 8.0)
	var gate_from := int((map.GATE_Y - map.FAR_Y) / 8.0) - 2
	for i in count:
		var y := map.FAR_Y + i * 8.0
		var x := map.wall_x(y)
		var is_gate := i >= gate_from and i < gate_from + 4
		var floor_poly := Polygon2D.new()
		floor_poly.position = Vector2(x, y - 13.0)
		var hh := map.wall_height
		floor_poly.polygon = PackedVector2Array([Vector2(0, 13 - hh), Vector2(16, 21 - hh), Vector2(42, 10 - hh), Vector2(26, 2 - hh)])
		floor_poly.color = [Color("#6B4A33"), Color("#7C7A7E"), Color("#74747C"), Color("#81808A")][lv] * (1.0 if i % 2 else 0.95)
		root.add_child(floor_poly)
		var joint := Line2D.new()
		joint.width = 1.0
		joint.default_color = Color(0.12, 0.1, 0.14, 0.4)
		joint.points = PackedVector2Array([Vector2(8, 17 - hh), Vector2(34, 6 - hh)])
		floor_poly.add_child(joint)
		var edge := Line2D.new()
		edge.width = 2.0
		edge.default_color = Color("#2B2530")
		edge.points = PackedVector2Array([Vector2(26, 2 - hh), Vector2(42, 10 - hh)])
		floor_poly.add_child(edge)
		var tex: Array = []
		for dmg in 3:
			tex.append(_strip_tex("gate", mini(lv, 2), dmg, i - gate_from) if is_gate else _strip_tex("wall", lv, mini(dmg, 1), i % 2))
		var h := (tex[0] as Texture2D).get_height() - 8
		var s := _sprite(tex[0], Vector2(x, y + 4.0), Vector2(0, -h - 4.0 + 1.0))
		var e := {"node": s, "tex": tex, "floor": floor_poly, "y": y + 4.0, "breach": not is_gate and absf(y + 4.0 - map.BREACH_Y) < 17.0, "edge": null, "order": data.rnd(i, 700), "base": s.offset, "hits": PackedFloat32Array()}
		if is_gate:
			gate_strips.append(e)
		else:
			strips.append(e)
	var gap := strips.filter(func(e: Dictionary) -> bool: return e.breach)
	if gap.size() > 1:
		gap[0].edge = _strip_tex("wall", lv, 2, 0)
		gap[-1].edge = _strip_tex("wall", lv, 2, 1)
	for ev: Dictionary in choreo.segment_events:
		for e in strips:
			if absf(e.y - ev.y) < 9.0:
				e.hits.append(ev.t)
	# muralha sul, de frente, a partir da torre do canto
	var c := map.corner()
	var frontal: Array = []
	for dmg in 3:
		frontal.append(ImageTexture.create_from_image(tile("wall", lv, dmg)))
	var tw := (frontal[0] as Texture2D).get_width()
	var th := (frontal[0] as Texture2D).get_height()
	for k in ceili((map.width + 260.0 - c.x) / tw):
		var x := c.x + k * tw
		var fl := Polygon2D.new()
		fl.position = Vector2(x, c.y - 14.0)
		fl.polygon = PackedVector2Array([Vector2(0, 14 - map.wall_height), Vector2(tw, 14 - map.wall_height), Vector2(tw, 2 - map.wall_height), Vector2(0, 2 - map.wall_height)])
		fl.color = [Color("#6B4A33"), Color("#7C7A7E"), Color("#74747C"), Color("#81808A")][lv]
		root.add_child(fl)
		var s := _sprite(frontal[0], Vector2(x, c.y + 2.0), Vector2(0, -th - 2.0))
		south.append({"node": s, "tex": frontal})
	_far_town()
	for spot in map.towers + [Vector2(map.wall_x(map.FAR_Y), map.FAR_Y), c, Vector2(c.x + 340.0, c.y + 3.0)]:
		_tower(spot, lv)
	for k in 7:
		var tex: Texture2D = Art.region("res://assets/sprites/effects/rubble.png", Rect2(0, 0, 40, 24)) if Art.has("effects", "rubble") else ImageTexture.create_from_image(_fallback("rubble", k, 0))
		var p := Vector2(map.wall_x(map.BREACH_Y) + (k - 3) * 9.0, map.BREACH_Y + (k - 3) * 4.5 + (4.0 if k % 2 else -2.0))
		var s := _sprite(tex, p, Vector2(-tex.get_width() / 2.0, -tex.get_height() + 4.0))
		s.flip_h = k % 2 == 1
		s.visible = false
		rubble.append(s)

## Casario ao longe, fechando o horizonte da cidade.
func _far_town() -> void:
	if not Art.has("fort", "town"):
		return
	var x := (map.wall_x(map.FAR_Y) if map.walls else map.wall_mid + 60.0) + 24.0
	var k := 0
	while x < map.width + 300.0:
		var s := _sprite(Art.piece("fort", "town"), Vector2(x, map.HORIZON + 18.0), Vector2(0, -71))
		s.flip_h = k % 2 == 1
		s.modulate = Color(0.68, 0.73, 0.86)
		x += 250.0
		k += 1

func _tower(p: Vector2, lv: int) -> void:
	var img := tile("tower", mini(lv, 2), 0)
	var tex := ImageTexture.create_from_image(img)
	_sprite(tex, p + Vector2(0, 7), Vector2(-tex.get_width() / 2.0, -tex.get_height() + 1.0))
	flags.append({"p": p + Vector2(0, 7), "h": tex.get_height() - (4.0 if lv == 0 else 16.0), "castle": false})

func _build_city() -> void:
	var lvl := clampi(int(data.fort.get("castleLevel", 0)), 0, 5)
	var list: Array = (data.fort.get("buildings", []) as Array).filter(func(b: Dictionary) -> bool: return not str(b.type) in ["castle", "walls", "archer_tower", "gatehouse", "moat", "traps", "bastion", "farm", "mine", "quarry", "sawmill", "port"])
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return hash(a.type) < hash(b.type))
	var spots: Array[Vector2] = []
	for k in 14:
		spots.append(Vector2(map.wall_mid - 10.0 + k * 58.0, 306.0 + (k % 2) * 17.0))
	for k in 5:
		spots.append(Vector2(map.castle.x + 90.0 + k * 54.0, 352.0 + (k % 2) * 22.0))
	spots = spots.filter(func(p: Vector2) -> bool: return (absf(p.x - map.castle.x) > 74.0 or lvl == 0) and (not map.walls or p.x > map.wall_x(p.y) + 84.0))
	var destroyed: Array = data.result().get("destroyed", [])
	var k := 0
	for p in spots:
		var b: Dictionary = list[k] if k < list.size() else {"type": "housing", "level": 1 + k % 3}
		if k >= list.size() + 4 and k % 3 == 0:
			k += 1
			continue
		var tex := Art.building(str(b.type), int(b.level))
		var e: Dictionary = Art.manifest.get("buildings", {}).get(str(b.type), {})
		var foot: Array = e.get("foot", [tex.get_width() / 2.0, tex.get_height()])
		var s := _sprite(tex, p, -Vector2(foot[0], foot[1]))
		var ruined: bool = k < list.size() and str(b.type) in destroyed
		buildings.append({"node": s, "type": str(b.type), "level": int(b.level), "ruin": ruined, "at": lerpf(_city_start(), float(data.n), data.rnd(k, 710)), "p": p, "state": "idle0"})
		if ruined and _city_start() < INF:
			choreo.add_lasting("fire", buildings[-1].at, p, 12.0, 1.0)
			choreo.add_lasting("smoke", buildings[-1].at, p, 26.0, 1.2)
		k += 1
	if not map.walls:
		_far_town()
	if lvl <= 0:
		return
	for dmg in 3:
		var img: Image = tile("castle_battle", lvl - 1, dmg)
		castle_tex.append(ImageTexture.create_from_image(img))
		_castle_tops.append(_profile(img))
	var h := (castle_tex[0] as Texture2D).get_height()
	castle = _sprite(castle_tex[0], map.castle + Vector2(0, 6), Vector2(-(castle_tex[0] as Texture2D).get_width() / 2.0, -h))
	flags.append({"p": map.castle + Vector2(0, 7), "h": h - 4.0, "castle": true})

func _profile(img: Image) -> PackedFloat32Array:
	var tops := PackedFloat32Array()
	for x in img.get_width():
		var top := 0.0
		for y in img.get_height():
			if img.get_pixel(x, y).a > 0.4:
				top = float(img.get_height() - y)
				break
		tops.append(top)
	return tops

## Altura da construcao que ainda esta de pe a `dx` pixels do centro do castelo (fogo e bandeira pousam nela).
func castle_height(dx: float) -> float:
	if castle == null:
		return INF
	var tops := _castle_tops[_castle_dmg]
	var c := int(tops.size() / 2.0 + dx)
	var top := 0.0
	for x in range(maxi(0, c - 4), mini(tops.size(), c + 5)):
		top = maxf(top, tops[x])
	return maxf(0.0, top - _castle_sink - 6.0)

func _city_start() -> float:
	for c: Dictionary in data.chapters:
		if c.stage in ["invasion", "inner", "keep"]:
			return float(c.from)
	return float(data.n) - 1.0

# --- estado em T --------------------------------------------------------------------------------

func update(t: float) -> void:
	if not map.fort:
		return
	if map.walls:
		_update_walls(t)
	for b in buildings:
		var state := "idle%d" % (int(t * 2.2) % 4 if t > 0.0 else 0)
		if b.ruin and t >= b.at:
			state = "destroyed" if t > b.at + 3.0 else "damaged"
		if state != b.state:
			b.state = state
			(b.node as Sprite2D).texture = Art.building(b.type, b.level, state)
	if castle != null:
		var full: float = maxf(1.0, float(data.fort.get("castleMax", 1)))
		var hp: float = data.series(data.castle, t) / full
		var dmg := 0 if hp > 0.66 else (1 if hp > 0.25 else 2)
		var fall := clampf((t - choreo.castle_falls_at) / 1.6, 0.0, 1.0)
		if fall > 0.0:
			dmg = 2
		castle.texture = castle_tex[dmg]
		var shaking := 0.0
		for ev: Dictionary in choreo.castle_events:
			if t >= ev.t and t < ev.t + 0.18:
				shaking = 1.0
		if fall > 0.0 and fall < 1.0:
			shaking = 2.0
		castle.position.x = map.castle.x + shaking * sin(t * 90.0)
		var h := castle.texture.get_height()
		var sink := ease(fall, 2.2) * h * 0.1
		_castle_dmg = dmg
		_castle_sink = sink
		castle.region_enabled = sink > 0.0
		if sink > 0.0:
			castle.region_rect = Rect2(0, 0, castle.texture.get_width(), h - sink)
			castle.offset.y = -h + sink

func _update_walls(t: float) -> void:
	var full := maxf(1.0, float(data.fort.get("wallMax", 1)))
	var ratio: float = data.series(data.wall, t) / full
	for e in strips:
		var s: Sprite2D = e.node
		var hit := 0
		var jolt := 0.0
		for ht in e.hits:
			if t >= ht:
				hit += 1
				if t < ht + 0.16:
					jolt = 1.5 * sin(t * 80.0)
		var worn: float = (1.0 - ratio) * 1.5 - e.order * 0.55
		var dmg := 0
		if worn > 0.22 or hit >= 1 and ratio < 0.94:
			dmg = 1
		if e.breach and ratio < 0.5:
			dmg = 2
		s.texture = e.tex[dmg]
		s.offset = e.base + Vector2(jolt, 0)
		if e.breach:
			var f := clampf((t - choreo.breach_at) / 0.55, 0.0, 1.0) if choreo.breach_at < INF else 0.0
			s.visible = f < 1.0
			if e.edge != null and f > 0.35:
				# as bordas da brecha ficam de pe, rasgadas
				s.visible = true
				s.region_enabled = false
				s.texture = e.edge
				(e.floor as CanvasItem).visible = false
				continue
			(e.floor as CanvasItem).visible = f < 0.25
			var h := s.texture.get_height()
			s.region_enabled = f > 0.0
			if f > 0.0:
				var sink := ease(f, 2.0) * h
				s.region_rect = Rect2(0, 0, STRIP, maxf(1.0, h - sink))
				s.offset.y = e.base.y + sink
	for i in rubble.size():
		rubble[i].visible = choreo.breach_at < INF and t > choreo.breach_at + 0.2 + i * 0.03
	var gmax := maxf(1.0, float(data.fort.get("gateMax", 1)))
	var gr: float = data.series(data.gate, t) / gmax
	var state := 0 if gr > 0.5 else 1
	if t >= choreo.gate_open_at:
		state = 2
	var shaking := 0.0
	for ev: Dictionary in choreo.gate_events:
		if t >= ev.t and t < ev.t + 0.14:
			shaking = 1.5 * sin(t * 90.0)
	for e in gate_strips:
		(e.node as Sprite2D).texture = e.tex[state]
		(e.node as Sprite2D).offset = e.base + Vector2(shaking, 0)

# --- arte provisoria, so ate as pecas de fort.json existirem --------------------------------------

func _fallback(kind: String, col: int, row: int) -> Image:
	var w := 32
	var h := 48
	match kind:
		"tower": w = 34; h = 84
		"gate": w = 48; h = 56
		"castle_battle": w = 128; h = 128
		"rubble": w = 24; h = 14
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	var level := col if kind != "gate" else _level() - 1
	var base: Color = Color("#7A5236") if kind == "wall" and level == 0 else Color("#777B80")
	for y in h:
		for x in w:
			var bx := (x + (4 if (y / 6) % 2 else 0)) / 8
			var shade := 0.86 + 0.2 * (float(hash(Vector2i(bx + col * 31, y / 6)) & 255) / 255.0)
			if y % 6 == 0 or (x + (4 if (y / 6) % 2 else 0)) % 8 == 0:
				shade *= 0.72
			if y < 7 and (x / 8) % 2 == 1:
				continue
			img.set_pixel(x, y, Color(base.r * shade, base.g * shade, base.b * shade * 1.05))
	for q in row * 40:
		var cx := hash(Vector2i(q, 5 + row)) % w
		var cy := hash(Vector2i(q, 9)) % h
		img.fill_rect(Rect2i(cx, cy, 2, 2), Color("#3A3640"))
	if kind == "gate":
		img.fill_rect(Rect2i(12, 24, 24, 32), Color("#1A1420") if col == 2 else Color("#5A3C28"))
	return img
