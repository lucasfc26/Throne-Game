extends Node2D
## Desenha a batalha em qualquer instante T a partir da coreografia. Nenhum estado proprio: buscar para tras e tao barato quanto avancar.
const Data := preload("res://scripts/battle/battle_data.gd")
const Layout := preload("res://scripts/battle/battle_layout.gd")
const Choreo := preload("res://scripts/battle/battle_choreo.gd")
const Fort := preload("res://scripts/battle/battle_fort.gd")
const PRE := Choreo.PRE
const S := Choreo.S
const TICK := Choreo.TICK
const SKY_TOP := -210.0
## As camadas de fundo tem o chao em y = 420; aqui o horizonte fica em 262
const BACK_SHIFT := -153.0
const PAL := {
	"plains": ["#33552F", "#41683A", "#527D43", "#66914C", "#86AB58"], "forest": ["#263F2C", "#315135", "#3F643D", "#517846", "#6B9150"],
	"mountains": ["#45454A", "#56565A", "#686765", "#7C7A72", "#989484"], "swamp": ["#2C3A30", "#3A4A36", "#4A5B3C", "#5D6D45", "#7C8650"],
	"desert": ["#A87B4C", "#BD9058", "#D0A566", "#DFB978", "#F0D294"], "snow": ["#93A8C4", "#B0C3D8", "#CCDAE8", "#E2EBF3", "#F6FAFC"],
	"water": ["#A3875A", "#B89B66", "#C9AE76", "#D9C088", "#E9D5A0"], "dungeon": ["#1F2130", "#2D3042", "#3C4054", "#4D5166", "#666A7C"],
}
const DIRT := {"desert": ["#8E6540", "#A67A4C", "#BD925E"], "snow": ["#6F6C78", "#8C8A94", "#A9AAB4"], "swamp": ["#3A3028", "#4B3F31", "#5F513C"], "mountains": ["#4B4038", "#5F5247", "#766859"]}
const SKY := {
	"plains": ["#3E6FA8", "#BFD6DC", "#5A7A6A", "#F2EFE4"], "forest": ["#476F92", "#C6D3C6", "#3F5F52", "#EDEBDD"], "mountains": ["#4A6590", "#C9CFD8", "#5C6780", "#EEF0F4"],
	"swamp": ["#4B5B58", "#A9AE8E", "#46544A", "#B9BCA2"], "desert": ["#4F7FB0", "#F0CE98", "#B4805A", "#F8E8C6"], "snow": ["#6E88AE", "#D6DFEA", "#7F93B4", "#F4F7FB"], "water": ["#3F78AE", "#CBDDE2", "#5F86A0", "#F4F1E6"],
}
const TINT := {"plains": "#FFFFFF", "forest": "#EAF2EA", "mountains": "#F0F2FA", "swamp": "#DDE4CF", "desert": "#FFF1DC", "snow": "#EDF3FF", "water": "#FFFDF6", "dungeon": "#A9A6CC"}
const WEATHER_TINT := {"clear": "#FFFFFF", "rain": "#CBD3E2", "storm": "#A0A9C6", "fog": "#D3D8DE", "snow": "#DCE4F2"}
const DEBRIS := {"rock": ["#5C5F66", "#7E8289", "#A2A6AA"], "wood": ["#4A3022", "#7A5236", "#A87B4C"], "dirt": ["#4A382A", "#6B5038", "#87694A"]}

var data: Data
var map: Layout
var choreo: Choreo
var fort: Fort
var t := 0.0
var reduce := false
var ground: ColorRect
var sky: ColorRect
var actor_root: Node2D
var _ground_draw: Node2D
var _air: Node2D
var _corpses: Node2D
var _back: Node2D
var _views: Array[Dictionary] = []
var _banners: Array[Dictionary] = []
var _flags: Array[Dictionary] = []
var _fires: Array[Dictionary] = []
var _smokes: Array[Dictionary] = []
var _marks: Array[Dictionary] = []
var _ladders: Array[Sprite2D] = []
var _layers: Array[Dictionary] = []
var _materials := {}
var _flash_materials := {}
var _unit_shader: Shader = preload("res://scripts/battle/unit.gdshader")
var _fx := {}
var _center := Vector2.ZERO
var _tint := Color.WHITE

func setup(d: Data) -> void:
	data = d
	map = Layout.new(data)
	choreo = Choreo.new(data, map)
	_build_back()
	_build_ground()
	_ground_draw = Node2D.new()
	_ground_draw.draw.connect(_draw_ground)
	add_child(_ground_draw)
	_corpses = Node2D.new()
	_corpses.y_sort_enabled = true
	add_child(_corpses)
	actor_root = Node2D.new()
	actor_root.y_sort_enabled = true
	add_child(actor_root)
	fort = Fort.new(data, map, choreo, actor_root, material_for(data.side_color("d")))
	_build_decor()
	_build_ladders()
	_build_actors()
	_build_lasting()
	_air = Node2D.new()
	_air.draw.connect(_draw_air)
	add_child(_air)
	for id in ["dust", "spark", "explosion", "blood", "impact", "slash", "smoke", "fire", "arrow", "bolt", "stone_shot", "fireball", "debris", "flag", "rubble"]:
		_fx[id] = _strip(id)
	var biome := "dungeon" if data.dungeon else str(data.rec.get("biome", "plains"))
	_tint = Color(TINT.get(biome, "#FFFFFF")) * (Color.WHITE if data.dungeon else Color(WEATHER_TINT.get(str(data.rec.get("weather", "clear")), "#FFFFFF")))
	modulate = _tint

func _strip(id: String) -> Dictionary:
	var e: Dictionary = Art.manifest.get("effects", {}).get(id, {})
	if e.is_empty():
		return {}
	return {"tex": Art.texture(e.file), "x": float(e.get("x", 0)), "y": float(e.get("y", 0)), "w": float(e.w), "h": float(e.h), "n": int(e.get("frames", 1)), "fps": float(e.get("fps", 10)), "pivot": Vector2(e.get("pivot", [e.w / 2.0, e.h / 2.0])[0], e.get("pivot", [e.w / 2.0, e.h / 2.0])[1])}

# --- cenario ------------------------------------------------------------------------------------

func _build_back() -> void:
	var biome := str(data.rec.get("biome", "plains"))
	var colors: Array = SKY.get(biome, SKY.plains)
	sky = ColorRect.new()
	sky.position = Vector2(-300, SKY_TOP)
	sky.size = Vector2(map.width + 600.0, Layout.HORIZON - SKY_TOP + 4.0)
	sky.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var m := ShaderMaterial.new()
	m.shader = preload("res://scripts/battle/sky.gdshader")
	m.set_shader_parameter("top", Color(colors[0] if not data.dungeon else "#0C0D16"))
	m.set_shader_parameter("low", Color(colors[1] if not data.dungeon else "#1C1D2C"))
	m.set_shader_parameter("ridge", Color(colors[2] if not data.dungeon else "#161724"))
	m.set_shader_parameter("cloud", Color(colors[3] if not data.dungeon else "#1C1D2C"))
	m.set_shader_parameter("size", sky.size)
	m.set_shader_parameter("cover", 0.0 if data.dungeon else (0.42 if str(data.rec.get("weather", "clear")) == "clear" else 0.95))
	sky.material = m
	add_child(sky)
	_back = Node2D.new()
	add_child(_back)
	var scene := "battle_" + ("plains" if biome == "water" else biome)
	if data.dungeon or not Art.manifest.get("backgrounds", {}).has(scene):
		return
	var overcast := str(data.rec.get("weather", "clear")) != "clear"
	for l: Dictionary in Art.manifest.backgrounds[scene]:
		var layer := {"w": float(l.w), "speed": float(l.speed), "nodes": []}
		for q in 4:
			var s := Sprite2D.new()
			s.texture = Art.texture(l.file)
			s.centered = false
			s.position.y = float(l.y) + BACK_SHIFT
			if overcast:
				s.modulate = Color(0.62, 0.66, 0.74) if float(l.speed) < 0.1 else Color(0.8, 0.83, 0.88)
			_back.add_child(s)
			layer.nodes.append(s)
		_layers.append(layer)
	# acima do desenho do ceu, a mesma cor do topo
	sky.material = null
	sky.color = Color(colors[0])
	var img := Art.texture(Art.manifest.backgrounds[scene][0].file).get_image()
	if img != null and not img.is_empty():
		if img.is_compressed():
			img.decompress()
		sky.color = img.get_pixel(4, 0) * (Color(0.62, 0.66, 0.74) if overcast else Color.WHITE)

func _pal(list: Array) -> Array[Color]:
	var out: Array[Color] = []
	for c: String in list:
		out.append(Color(c))
	return out

func _build_ground() -> void:
	var biome := "dungeon" if data.dungeon else str(data.rec.get("biome", "plains"))
	var weather := str(data.rec.get("weather", "clear"))
	ground = ColorRect.new()
	ground.position = Vector2(-300, Layout.HORIZON)
	ground.size = Vector2(map.width + 600.0, 560.0)
	ground.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var m := ShaderMaterial.new()
	m.shader = preload("res://scripts/battle/ground.gdshader")
	var set_param := func(k: String, v: Variant) -> void: m.set_shader_parameter(k, v)
	set_param.call("pal", _pal(PAL.get(biome, PAL.plains)))
	set_param.call("dirt", _pal(DIRT.get(biome, ["#5A432F", "#73583C", "#8D6F4B"])))
	set_param.call("size", ground.size)
	set_param.call("origin", ground.position)
	set_param.call("dungeon", data.dungeon)
	set_param.call("walls", map.walls)
	set_param.call("city", map.fort)
	set_param.call("wall_mid", map.wall_mid)
	set_param.call("gate_y", Layout.GATE_Y)
	set_param.call("corner_y", Layout.CORNER_Y)
	set_param.call("moat", map.moat)
	set_param.call("mud_x", map.center)
	set_param.call("wet", 1.0 if weather in ["rain", "storm"] else 0.0)
	set_param.call("cover", 0.42 if weather == "snow" and biome != "snow" else (0.36 if biome == "snow" and map.fort else 0.0))
	set_param.call("clouds", 1.0 if weather == "clear" and not data.dungeon else 0.0)
	set_param.call("tufts", {"desert": 0.12, "snow": 0.1, "mountains": 0.25, "dungeon": 0.0, "water": 0.2}.get(biome, 0.7))
	set_param.call("feather", 34.0 if biome == "desert" else 0.0)
	ground.material = m
	add_child(ground)

func _build_decor() -> void:
	if data.dungeon:
		_build_cave()
		return
	var biome := str(data.rec.get("biome", "plains"))
	var trees: Array = []
	var small: Array = []
	var decor: Dictionary = Art.manifest.get("decor", {})
	for id: String in decor:
		var e: Dictionary = decor[id]
		if not biome in e.get("biomes", []) or int(e.get("frames", 1)) > 1:
			continue
		if float(e.h) > 26.0:
			trees.append(id)
		else:
			small.append(id)
	var put := func(id: String, p: Vector2) -> void:
		var e: Dictionary = decor[id]
		var s := Sprite2D.new()
		s.texture = Art.piece("decor", id)
		s.centered = false
		s.position = p
		s.offset = -Vector2(e.foot[0], e.foot[1])
		actor_root.add_child(s)
	var limit := map.width + 200.0 if not map.fort else (map.wall_x(Layout.FAR_Y) - 60.0 if map.walls else map.wall_mid + 120.0)
	if not trees.is_empty():
		var x := -260.0
		var k := 0
		while x < limit:
			k += 1
			x += 14.0 + data.rnd(k, 800) * (34.0 if biome == "forest" else 130.0)
			if x < limit:
				put.call(trees[int(data.rnd(k, 801) * trees.size())], Vector2(x, Layout.HORIZON + 6.0 + data.rnd(k, 802) * 24.0))
		var end := map.width + 200.0 if not map.fort else (map.corner().x - 30.0 if map.walls else map.wall_mid + 300.0)
		x = -260.0
		while x < end:
			k += 1
			x += 90.0 + data.rnd(k, 803) * 170.0
			if x < end:
				put.call(trees[int(data.rnd(k, 804) * trees.size())], Vector2(x, 536.0 + data.rnd(k, 805) * 60.0))
	if not small.is_empty():
		for k in 46:
			var p := Vector2(data.rnd(k, 806) * (map.width + 300.0) - 150.0, Layout.HORIZON + 14.0 + data.rnd(k, 807) * 290.0)
			if p.y > Layout.TOP and p.y < Layout.BOTTOM + 12.0 and data.rnd(k, 808) < 0.75:
				continue
			if map.fort and p.x > map.wall_x(p.y) - 70.0:
				continue
			put.call(small[int(data.rnd(k, 809) * small.size())], p)

func _build_ladders() -> void:
	if not map.walls or choreo.climb_at == INF or not Art.has("fort", "ladder"):
		return
	for y: float in map.ladders:
		var s := Sprite2D.new()
		s.texture = Art.piece("fort", "ladder")
		s.centered = false
		s.position = Vector2(map.wall_x(y) - 9.0, y + 3.0)
		s.offset = Vector2(-7, -55)
		s.rotation = 0.16
		s.scale.y = clampf((map.wall_height + 10.0) / 52.0, 0.5, 1.0)
		actor_root.add_child(s)
		_ladders.append(s)

## A masmorra tem alvenaria (cripta, fortaleza, templo) ou rocha viva (cavernas e minas), pelo nome do lugar.
func _build_cave() -> void:
	var place := str(data.rec.get("territoryName", "")).to_lower()
	var natural := place.contains("caverna") or place.contains("mina") or place.contains("covil")
	var m := ShaderMaterial.new()
	m.shader = preload("res://scripts/battle/cave.gdshader")
	m.set_shader_parameter("size", sky.size)
	m.set_shader_parameter("origin", sky.position)
	m.set_shader_parameter("built", not natural)
	m.set_shader_parameter("stone", Color("#5A4B4C") if natural else Color("#505468"))
	sky.material = m
	(ground.material as ShaderMaterial).set_shader_parameter("natural", natural)
	for k in ceili((map.width + 500.0) / 210.0):
		var x := 60.0 + (k - 1) * 210.0
		_brazier(Vector2(x, Layout.HORIZON + 7.0))
		if k % 2 == 0:
			_brazier(Vector2(x - 105.0, 512.0))
	# ossadas, pedras e ruinas dos biomas aridos dao entulho a caverna
	var junk: Array = (Art.manifest.get("decor", {}) as Dictionary).keys().filter(func(id: String) -> bool: return id.contains("rock") or id.contains("bone") or id.contains("skull") or id.contains("stone"))
	if junk.is_empty():
		return
	for k in 26:
		var e: Dictionary = Art.manifest.decor[junk[int(data.rnd(k, 820) * junk.size())]]
		if float(e.h) > 30.0:
			continue
		var s := Sprite2D.new()
		s.texture = Art.region(e.file, Rect2(e.x, e.y, e.w, e.h))
		s.centered = false
		s.position = Vector2(data.rnd(k, 821) * map.width, (Layout.HORIZON + 14.0 + data.rnd(k, 822) * 22.0) if k % 2 else 500.0 + data.rnd(k, 822) * 60.0)
		s.offset = -Vector2(e.foot[0], e.foot[1])
		s.modulate = Color(0.62, 0.62, 0.78)
		actor_root.add_child(s)

func _brazier(p: Vector2) -> void:
	if Art.has("fort", "brazier"):
		var s := Sprite2D.new()
		s.texture = Art.piece("fort", "brazier")
		s.centered = false
		s.position = p
		s.offset = Vector2(-7, -23)
		s.modulate = Color(1.35, 1.3, 1.2)
		actor_root.add_child(s)
	choreo.lasting.append({"k": "fire", "t": -99.0, "p": p + Vector2(0, 1), "h": 17.0, "z": 0.7, "until": INF, "s": int(p.x)})

# --- bonecos ------------------------------------------------------------------------------------

func material_for(color: Color, flash := false) -> ShaderMaterial:
	var pool := _flash_materials if flash else _materials
	if not pool.has(color):
		var m := ShaderMaterial.new()
		m.shader = _unit_shader
		m.set_shader_parameter("team", color)
		m.set_shader_parameter("flash", 0.42 if flash else 0.0)
		pool[color] = m
	return pool[color]

func _meta(unit: String) -> Dictionary:
	if unit == "general":
		unit = "knight"
	var e: Dictionary = Art.manifest.get("units", {}).get(unit, {})
	if e.is_empty():
		e = Art.manifest.get("characters", {}).get(unit, {})
	if e.is_empty():
		return {"tex": Art.texture(""), "w": 16.0, "h": 16.0, "foot": Vector2(8, 16), "anims": {"idle": {"row": 0, "frames": 1, "fps": 1.0, "loop": true}}, "ox": 0.0, "oy": 0.0}
	return {"tex": Art.texture(e.file), "w": float(e.w), "h": float(e.h), "foot": Vector2(e.foot[0], e.foot[1]), "anims": e.anims, "ox": float(e.get("x", 0)), "oy": float(e.get("y", 0))}

func _build_actors() -> void:
	var metas := {}
	for a: Choreo.Actor in choreo.actors:
		if not metas.has(a.unit):
			metas[a.unit] = _meta(a.unit)
		var meta: Dictionary = metas[a.unit]
		var color: Color = data.color(data.groups[a.group].color) if a.group >= 0 else data.side_color("a" if a.side == 0 else "d")
		var s := Sprite2D.new()
		s.texture = meta.tex
		s.centered = false
		s.region_enabled = true
		s.material = material_for(color)
		actor_root.add_child(s)
		_views.append({"a": a, "s": s, "m": meta, "color": color, "flash": false, "phase": data.rnd(a.id, 900) * 7.0, "row": -1, "col": -1, "flip": false, "h": meta.h})
	# estandarte por grupo: segue o primeiro homem vivo
	var flown := {}
	for g in data.groups.size():
		var key := "%s|%s|%s|%s" % [data.groups[g].side, data.groups[g].kingdom, data.groups[g].category, data.groups[g].post]
		if data.groups[g].category == "siege" or data.groups[g].unit in Data.MONSTERS or flown.has(key) or data.sprites(g, 0) < 3:
			continue
		flown[key] = true
		_banners.append({"list": choreo.by_group[g], "color": data.color(data.groups[g].color), "node": _flag_node(data.color(data.groups[g].color)), "big": false})
	for id in choreo.generals:
		_banners.append({"list": [choreo.generals[id]], "color": data.side_color(id), "node": _flag_node(data.side_color(id), true), "big": true})
	for f in fort.flags:
		var n := _flag_node(data.side_color("d"))
		n.position = f.p
		n.get_child(0).position.y = -f.h
		_flags.append({"node": n, "castle": f.castle, "h": f.h, "p": f.p})

func _flag_node(color: Color, royal := false) -> Node2D:
	var n := Node2D.new()
	var holder := Node2D.new()
	n.add_child(holder)
	holder.add_child(Node2D.new())
	if royal and Art.has("fort", "war_banner"):
		var w := Sprite2D.new()
		w.texture = Art.piece("fort", "war_banner")
		w.centered = false
		w.offset = Vector2(-9, -47)
		w.material = material_for(color)
		holder.add_child(w)
	elif Art.has("effects", "flag"):
		var s := Art.sprite("effects", "flag", color, "default")
		s.pause()
		holder.add_child(s)
	else:
		var p := Polygon2D.new()
		p.polygon = PackedVector2Array([Vector2(1, 0), Vector2(13, 3), Vector2(1, 8)])
		p.color = color
		holder.add_child(p)
	actor_root.add_child(n)
	return n

func _build_lasting() -> void:
	for e: Dictionary in choreo.lasting:
		match str(e.k):
			"fire":
				if _fires.size() > 140:
					continue
				var s: AnimatedSprite2D = null
				if Art.has("effects", "fire"):
					s = Art.sprite("effects", "fire", Color.WHITE, "default")
					s.pause()
					s.scale = Vector2.ONE * (1.0 if e.z < 1.2 else 2.0)
					s.position = e.p + Vector2(0, 1)
					s.offset.y -= e.h
					actor_root.add_child(s)
				_fires.append({"e": e, "s": s, "oy": s.offset.y if s != null else 0.0})
			"smoke": _smokes.append(e)
			_: _marks.append(e)

# --- quadro a quadro ----------------------------------------------------------------------------

func seek(time: float) -> void:
	t = time
	_center = Vector2.ZERO
	for v in _views:
		_pose(v)
	for b in _banners:
		_pose_banner(b)
	fort.update(t)
	for i in _ladders.size():
		var up := clampf((t - choreo.climb_at - i * 0.05) / 0.3, 0.0, 1.0)
		_ladders[i].visible = up > 0.0
		_ladders[i].rotation = lerpf(-1.1, 0.16, ease(up, 0.5))
	var frame := int(maxf(t + PRE, 0.0) * TICK * 7.0)
	var captured: bool = data.winner() == "a" and (bool(data.result().get("territoryCaptured", false)) or choreo.castle_falls_at < INF)
	for f in _flags:
		var holder: Node2D = f.node.get_child(0)
		var k := clampf((t - choreo.capture_at) / 1.4, 0.0, 1.0) if captured else 0.0
		# desce a bandeira velha, sobe a nova
		var drop := sin(k * PI) * 16.0
		holder.get_child(1).position.y = drop
		var color: Color = data.side_color("a") if k > 0.5 else data.side_color("d")
		if holder.get_child(1) is AnimatedSprite2D:
			(holder.get_child(1) as AnimatedSprite2D).material = material_for(color)
			(holder.get_child(1) as AnimatedSprite2D).frame = frame % 4
		if f.castle:
			holder.position.y = -minf(f.h, fort.castle_height(0.0) + 4.0)
	for f in _fires:
		var e: Dictionary = f.e
		if f.s != null:
			var on: bool = t >= e.t and t < e.until
			f.s.visible = on
			if on:
				if e.get("castle", false):
					f.s.offset.y = f.oy + maxf(0.0, e.h - fort.castle_height(e.p.x - map.castle.x))
				f.s.frame = (frame * 3 / 2 + int(e.s)) % maxi(1, f.s.sprite_frames.get_frame_count("default"))
	var gm := ground.material as ShaderMaterial
	gm.set_shader_parameter("t", (t + PRE) * TICK)
	gm.set_shader_parameter("mud", clampf((t - 1.0) / maxf(6.0, data.n * 0.6), 0.0, 1.0))
	if sky.material != null:
		(sky.material as ShaderMaterial).set_shader_parameter("t", (t + PRE) * TICK)
	_ground_draw.queue_redraw()
	_air.queue_redraw()

## Quantos bonecos vivos o grupo mostra agora (usado pela verificacao automatica).
func living(g: int) -> int:
	var c := 0
	for a: Choreo.Actor in choreo.by_group[g]:
		if t >= a.born and t < a.die:
			c += 1
	return c

func _pose(v: Dictionary) -> void:
	var a: Choreo.Actor = v.a
	var s: Sprite2D = v.s
	if t < a.born:
		s.visible = false
		return
	s.visible = true
	var dead := t >= a.die
	var at_t := minf(t, a.die)
	var f := clampf((at_t + PRE) * S, 0.0, a.track.size() - 1.001)
	var i := int(f)
	var u := f - i
	var p0 := a.track[i]
	var p1 := a.track[i + 1]
	var pos := p0.lerp(p1, u)
	var h := lerpf(a.high[i], a.high[i + 1], u)
	var mode := a.modes[i]
	var flip := a.faces[i] == 0
	var speed := absf(p1.x - p0.x) + absf(p1.y - p0.y) * 0.8
	var anims: Dictionary = v.m.anims
	var anim := "idle"
	var frame := -1
	var clock: float = (t + PRE) * TICK
	var flash := false
	if dead:
		var since := t - a.die
		var k := clampf(since / 0.34, 0.0, 1.0)
		pos += a.die_vec * ease(k, 0.4)
		if a.die_drop:
			h = maxf(0.0, h * (1.0 - since * since * 5.6))
		anim = "death"
		frame = mini(int(anims.get("death", {"frames": 1}).frames) - 1, int(since * TICK * float(anims.get("death", {"fps": 9}).get("fps", 9))))
		flash = since < 0.05
		var fade := clampf((since - 1.5) / 5.0, 0.0, 1.0)
		s.modulate = Color(1, 1, 1, 1).lerp(Color(0.72, 0.68, 0.74, 0.62), fade)
		_lay(s, _corpses if since > 0.7 and h < 1.0 else actor_root)
	else:
		_lay(s, actor_root)
		s.modulate = Color.WHITE
		var na := a.attacks.bsearch(t + 0.32)
		if na > 0 and anims.has("attack"):
			var an: Dictionary = anims.attack
			var lead := float(an.get("hit", 2)) / float(an.fps) / TICK
			for q in range(na - 1, maxi(-1, na - 3), -1):
				var from: float = a.attacks[q] - lead
				var fr := floori((t - from) * TICK * float(an.fps))
				if fr >= 0 and fr < int(an.frames) and speed < 26.0:
					anim = "attack"
					frame = fr
					break
		if frame < 0 and not a.hits.is_empty():
			for q in range(a.hits.size() - 1, maxi(-1, a.hits.size() - 40), -1):
				var ago: float = t - a.hits[q]
				if ago >= 0.0 and ago < 0.24:
					anim = "defend" if anims.has("defend") and a.hits.size() % 2 == 0 and mode == Choreo.Mode.FIGHT else "hit"
					frame = mini(int(anims.get(anim, {"frames": 1}).frames) - 1, int(ago * TICK * 10.0))
					flash = ago < 0.045
					pos.x += (3.0 if flip else -3.0) * (1.0 - ago / 0.24)
					break
		if frame < 0:
			if speed > 21.0:
				anim = "run"
			elif speed > 1.2 or absf(a.high[i + 1] - a.high[i]) > 1.0:
				anim = "walk"
			elif mode == Choreo.Mode.CHEER and t > choreo.capture_at + v.phase * 0.05:
				anim = "victory"
			elif mode == Choreo.Mode.KNEEL:
				anim = "defend"
			if not anims.has(anim):
				anim = "walk" if anims.has("walk") and anim == "run" else "idle"
			var an: Dictionary = anims[anim]
			frame = int(clock * float(an.fps) + v.phase) % int(an.frames)
	if not anims.has(anim):
		anim = "idle"
		frame = 0
	var row := int(anims[anim].row)
	frame = clampi(frame, 0, int(anims[anim].frames) - 1)
	var m: Dictionary = v.m
	if row != v.row or frame != v.col:
		v.row = row
		v.col = frame
		s.region_rect = Rect2(m.ox + frame * m.w, m.oy + row * m.h, m.w, m.h)
	s.flip_h = flip
	s.position = pos
	s.offset = Vector2(-(m.w - m.foot.x) if flip else -m.foot.x, -m.foot.y - h)
	if flash != v.flash:
		v.flash = flash
		s.material = material_for(v.color, flash)

## Corpos vao para a camada de baixo: os vivos passam por cima.
func _lay(s: Sprite2D, layer: Node2D) -> void:
	if s.get_parent() != layer:
		s.get_parent().remove_child(s)
		layer.add_child(s)

func _pose_banner(b: Dictionary) -> void:
	var n: Node2D = b.node
	var who: Choreo.Actor = null
	for a: Choreo.Actor in b.list:
		if t >= a.born and t < a.die:
			who = a
			break
	n.visible = who != null and who.modes[clampi(int((t + PRE) * S), 0, who.modes.size() - 1)] != Choreo.Mode.FLEE
	if not n.visible:
		return
	var h := choreo.height(who, t)
	n.position = choreo.at(who, t) + Vector2(0, -0.5)
	var holder: Node2D = n.get_child(0)
	holder.position = Vector2(-6 if who.side == 0 else 6, -h - (2.0 if not b.big else 14.0))
	if holder.get_child(1) is AnimatedSprite2D:
		(holder.get_child(1) as AnimatedSprite2D).frame = (int((t + PRE) * TICK * 7.0) + b.list.size()) % 4

# --- desenho em lote ----------------------------------------------------------------------------

func _blit(node: Node2D, strip: Dictionary, frame: int, p: Vector2, size := 1.0, angle := 0.0, tint := Color.WHITE) -> void:
	node.draw_set_transform(p, angle, Vector2(size, size))
	node.draw_texture_rect_region(strip.tex, Rect2(-strip.pivot, Vector2(strip.w, strip.h)), Rect2(strip.x + frame * strip.w, strip.y, strip.w, strip.h), tint)

func _draw_ground() -> void:
	for e in _marks:
		if t < e.t or t >= e.until:
			continue
		var p: Vector2 = e.p - Vector2(0, e.h)
		match str(e.k):
			"scorch":
				_ground_draw.draw_set_transform(p, 0.0, Vector2(1.0, 0.5))
				_ground_draw.draw_circle(Vector2.ZERO, 15.0, Color(0.08, 0.06, 0.08, 0.45))
				_ground_draw.draw_circle(Vector2(1, 1), 9.0, Color(0.05, 0.04, 0.06, 0.5))
			"spikes":
				_ground_draw.draw_set_transform(p)
				for q in 4:
					_ground_draw.draw_line(Vector2(q * 4 - 7, 2), Vector2(q * 4 - 5, -7), Color("#7A5236"), 2.0)
			"weapon":
				_ground_draw.draw_set_transform(p, (e.s % 7) * 0.9)
				if e.s % 3 == 0:
					_ground_draw.draw_rect(Rect2(-3, -2, 6, 5), Color("#5B3E2B"))
					_ground_draw.draw_rect(Rect2(-1, -1, 2, 2), Color("#A9B2BC"))
				else:
					_ground_draw.draw_line(Vector2(-5, 0), Vector2(3, 0), Color("#B7C0CA"), 1.0)
					_ground_draw.draw_line(Vector2(3, 0), Vector2(6, 0), Color("#6B4A33"), 1.0)
	_draw_causeways()
	_ground_draw.draw_set_transform(Vector2.ZERO)
	# sombras dos projeteis
	var b := floori(t) + PRE
	for q in range(maxi(0, b - 1), mini(choreo.shots.size(), b + 1)):
		for s: Dictionary in choreo.shots[q]:
			if t >= s.t0 and t < s.t1:
				var u: float = (t - s.t0) / (s.t1 - s.t0)
				var g: Vector2 = (s.p0 as Vector2).lerp(s.p1, u)
				var w := 7.0 if s.k == "stone_shot" else 4.0
				_ground_draw.draw_rect(Rect2(g.x - w * 0.5, g.y - 1.0, w, 2.0), Color(0.04, 0.05, 0.09, 0.35))

## Fachinas e tabuas lancadas sobre o fosso nos pontos de escalada, e as escadas encostadas.
func _draw_causeways() -> void:
	if not map.walls or t < choreo.climb_at or map.moat <= 0.0:
		return
	for y: float in choreo.crossings:
		var p := Vector2(map.wall_x(y), y)
		for q in 9:
			var c := p + Vector2(-13.0 - q * 6.4, 1.0 + q * 0.7)
			_ground_draw.draw_set_transform(c, 0.42)
			_ground_draw.draw_rect(Rect2(-2, -9, 6, 18), Color("#2A1B16"))
			_ground_draw.draw_rect(Rect2(-1, -8, 4, 16), Color("#7A5539") if q % 2 else Color("#694730"))

func _shot_pos(s: Dictionary, u: float) -> Vector2:
	var g: Vector2 = (s.p0 as Vector2).lerp(s.p1, u)
	return Vector2(g.x, g.y - lerpf(s.h0, s.h1, u) - s.arc * 4.0 * u * (1.0 - u))

func _draw_air() -> void:
	# flechas cravadas (muralha, chao, escudos)
	for e in _marks:
		if e.k == "stuck" and t >= e.t and t < e.until:
			_air.draw_set_transform(e.p - Vector2(0, e.h), 0.9 + (e.s % 5) * 0.1 if e.s % 2 else 2.0)
			_air.draw_line(Vector2(-7, 0), Vector2(0, 0), Color("#8A6A45", clampf(e.until - t, 0.0, 1.0)), 1.0)
			_air.draw_line(Vector2(-8, 0), Vector2(-6, 0), Color("#E8DCC0", clampf(e.until - t, 0.0, 1.0)), 2.0)
	_air.draw_set_transform(Vector2.ZERO)
	for e in _smokes:
		if t < e.t or t >= e.until + 1.0 or _fx.smoke.is_empty():
			continue
		var base: float = e.h
		if e.get("castle", false):
			base = minf(base, fort.castle_height(e.p.x - map.castle.x) + 14.0)
		for q in 6:
			var life := fposmod((t - e.t) * 0.34 + q / 6.0, 1.0)
			if (t - e.t) * 0.34 < life - 0.02:
				continue
			var p: Vector2 = e.p + Vector2(sin(q * 2.4 + t * 0.7) * 4.0 + life * 26.0, -base - life * 74.0 * e.z)
			_blit(_air, _fx.smoke, mini(int(_fx.smoke.n) - 1, int(life * _fx.smoke.n)), p, e.z * (1.0 if life < 0.5 else 1.5), 0.0, Color(0.42, 0.40, 0.45, 0.62 * (1.0 - life)))
	var b := floori(t) + PRE
	for q in range(maxi(0, b - 2), mini(choreo.fx.size(), b + 1)):
		for e: Dictionary in choreo.fx[q]:
			var ago: float = (t - e.t) * TICK
			if ago < 0.0 or ago > 1.6:
				continue
			_draw_fx(e, ago)
	for q in range(maxi(0, b - 1), mini(choreo.shots.size(), b + 1)):
		for s: Dictionary in choreo.shots[q]:
			if t < s.t0 or t >= s.t1:
				continue
			var u: float = (t - s.t0) / (s.t1 - s.t0)
			var p := _shot_pos(s, u)
			var angle := (_shot_pos(s, minf(1.0, u + 0.02)) - _shot_pos(s, maxf(0.0, u - 0.02))).angle()
			var strip: Dictionary = _fx.get(s.k, {})
			if s.k == "stone_shot":
				if strip.is_empty():
					_air.draw_circle(p, 4.0, Color("#777B80"))
				else:
					_blit(_air, strip, int((t - s.t0) * 14.0) % int(strip.n), p)
			elif s.k == "fireball":
				for z in 4:
					var back := _shot_pos(s, maxf(0.0, u - 0.05 * (z + 1)))
					_air.draw_set_transform(Vector2.ZERO)
					_air.draw_circle(back, 5.0 - z, Color(1.0, 0.55 - z * 0.1, 0.15, 0.55 - z * 0.12))
				if strip.is_empty():
					_air.draw_circle(p, 5.0, Color("#FFB347"))
				else:
					_blit(_air, strip, int((t - s.t0) * 14.0) % int(strip.n), p, 1.0, angle)
			elif strip.is_empty():
				_air.draw_set_transform(p, angle)
				_air.draw_line(Vector2(-7, 0), Vector2(1, 0), Color("#6B4A33"), 1.0)
				_air.draw_line(Vector2(1, 0), Vector2(3, 0), Color("#E6EBF0"), 2.0)
			else:
				_blit(_air, strip, 0, p, 0.7, angle)
	_air.draw_set_transform(Vector2.ZERO)

func _draw_fx(e: Dictionary, ago: float) -> void:
	var p: Vector2 = e.p - Vector2(0, e.h)
	var kind: String = e.k
	if DEBRIS.has(kind):
		_air.draw_set_transform(Vector2.ZERO)
		var colors: Array = DEBRIS[kind]
		for q in int(9 * e.z):
			var r := (hash(Vector2i(e.s, q)) & 1023) / 1023.0
			var r2 := (hash(Vector2i(q, e.s)) & 1023) / 1023.0
			var v: Vector2 = Vector2((r - 0.5) * 170.0, -60.0 - r2 * 130.0) * (0.6 + 0.4 * e.z)
			var floor_y: float = e.p.y + (r2 - 0.4) * 14.0
			var g: Vector2 = p + v * ago + Vector2(0, 210.0 * ago * ago)
			if g.y > floor_y:
				# quica e para
				g = Vector2(p.x + v.x * (ago * 0.35 + 0.35), floor_y)
			var size := 2.0 + floorf(r2 * 3.0)
			var col := Color(colors[q % 3])
			col.a = 1.0 - smoothstep(1.1, 1.6, ago)
			_air.draw_rect(Rect2(g.floor(), Vector2(size, maxf(2.0, size - 1.0))), col)
		return
	var strip: Dictionary = _fx.get(kind, {})
	if strip.is_empty():
		if ago < 0.4:
			_air.draw_set_transform(Vector2.ZERO)
			_air.draw_circle(p, (4.0 + ago * 22.0) * e.z, Color({"dust": "#B8A78A", "blood": "#8E2B2B", "spark": "#FFE9A8", "explosion": "#F2A03C"}.get(kind, "#E8DCC0"), 0.6 * (1.0 - ago / 0.4)))
		return
	var frame := int(ago * strip.fps)
	if frame >= strip.n:
		return
	var tint := Color.WHITE
	var size: float = e.z
	if kind == "dust":
		tint = Color(1, 1, 1, 0.8)
		p.y -= ago * 10.0
	_blit(_air, strip, frame, p, size, 0.0, tint)

func center_of(side: int) -> Vector2:
	var sum := Vector2.ZERO
	var c := 0
	for v in _views:
		var a: Choreo.Actor = v.a
		if a.side == side and t >= a.born and t < a.die and a.group >= 0:
			var p := (v.s as Sprite2D).position
			if p.x > -40.0 and p.x < map.width + 40.0:
				sum += p
				c += 1
	return sum / c if c > 0 else Vector2(map.center, Layout.MID)

func parallax(cam: Vector2, view: Vector2) -> void:
	for l in _layers:
		var w: float = l.w
		var x := cam.x - view.x * 0.5
		var shift := x * (1.0 - float(l.speed))
		for q in l.nodes.size():
			(l.nodes[q] as Sprite2D).position.x = shift + (floorf((x - shift) / w) + q) * w

func shake_at(time: float) -> Vector2:
	var amount := 0.0
	for s: Vector2 in choreo.shakes:
		var ago := time - s.x
		if ago >= 0.0 and ago < 0.7:
			amount += s.y * pow(1.0 - ago / 0.7, 2.0)
	amount = minf(amount, 12.0)
	return Vector2(sin(time * 71.0), cos(time * 59.0)) * amount

func flash_at(time: float) -> float:
	var amount := 0.0
	for s: Vector2 in choreo.flashes:
		var ago := time - s.x
		if ago >= 0.0 and ago < 0.16:
			amount = maxf(amount, s.y * (1.0 - ago / 0.16))
	return amount
