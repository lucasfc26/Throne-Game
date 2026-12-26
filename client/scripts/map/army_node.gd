extends Node2D
## Grupo de figuras que representa um exercito: 3 a 7 soldados conforme o tamanho, com estandarte e contagem.
const Kit := preload("res://scripts/panels/kit.gd")
const FORMATION: Array[Vector2] = [Vector2(0, 2), Vector2(-11, -3), Vector2(11, -3), Vector2(-7, 8), Vector2(8, 8), Vector2(-18, 5), Vector2(18, 5)]
const NEVER := ["ram", "catapult", "trebuchet", "siege_tower"]

var army_id := ""
var owner_color := Color.WHITE
var size := 0
var figures: Array[AnimatedSprite2D] = []
var _signature := 0
var _flag: AnimatedSprite2D
var _tent: Node2D
var _walking := false
var _dust: CPUParticles2D

func setup(info: Dictionary) -> void:
	army_id = str(info.get("id", info.get("armyId", "")))
	owner_color = Game.color_of(info.get("color"))
	size = int(info.get("size", 0))
	var camp: bool = info.get("camp", false)
	var signature := hash([army_id, info.get("color"), size, info.get("units"), info.get("lead"), camp])
	if signature == _signature:
		return
	_signature = signature
	y_sort_enabled = true
	for c in get_children():
		c.queue_free()
	figures.clear()
	_dust = null
	if camp:
		_tent = _tent_node()
		add_child(_tent)
	var list := _lineup(info)
	for i in list.size():
		var s: AnimatedSprite2D = Art.sprite("units", list[i], owner_color, "idle")
		s.position = FORMATION[i]
		s.frame = i % maxi(1, s.sprite_frames.get_frame_count(s.animation))
		s.speed_scale = 0.9 + 0.07 * i
		add_child(s)
		figures.append(s)
	_flag = Art.sprite("effects", "flag", owner_color, "default")
	_flag.position = Vector2(-1, -5)
	add_child(_flag)

func _tent_node() -> Node2D:
	var id := "camp" if size >= 60 else "tent"
	var s := AnimatedSprite2D.new()
	var sf := SpriteFrames.new()
	var e: Dictionary = Art.manifest.buildings.get(id, {})
	sf.set_animation_speed("default", 6.0)
	for i in int(e.get("frames", 1)):
		sf.add_frame("default", Kit.sheet(id, i))
	s.sprite_frames = sf
	s.centered = false
	var foot: Array = e.get("foot", [24, 40])
	s.offset = -Vector2(foot[0], foot[1])
	s.position = Vector2(-2, -9)
	s.material = Art.team_material(owner_color)
	s.play("default")
	return s

## Unidades mais numerosas na frente; sem a composicao exata, repete a unidade lider conhecida
func _lineup(info: Dictionary) -> Array[String]:
	var n := 3
	for limit in [60, 180, 450, 1000]:
		if size >= limit:
			n += 1
	var lead := str(info.get("lead", "infantry"))
	var out: Array[String] = [lead]
	var units: Variant = info.get("units")
	if units is Dictionary and not (units as Dictionary).is_empty():
		var kinds: Array = (units as Dictionary).keys()
		kinds = kinds.filter(func(k: String) -> bool: return int(units[k]) > 0)
		kinds.sort_custom(func(a: String, b: String) -> bool: return int(units[a]) > int(units[b]))
		if not kinds.is_empty():
			out = []
			var i := 0
			while out.size() < n:
				out.append(kinds[i % kinds.size()])
				i += 1
	while out.size() < n:
		out.append(lead)
	return out

func walk(on: bool, direction := Vector2.ZERO) -> void:
	if on and _dust == null:
		_dust = _make_dust()
		add_child(_dust)
	if _dust:
		_dust.emitting = on
	for s in figures:
		if absf(direction.x) > 0.1:
			s.scale.x = -1.0 if direction.x < 0.0 else 1.0
		if on != _walking:
			play(s, "walk" if on else "idle")
	_walking = on

func act(anim: String) -> void:
	for s in figures:
		play(s, anim)

func play(s: AnimatedSprite2D, anim: String) -> void:
	if s.sprite_frames.has_animation(anim):
		s.play(anim)

func _make_dust() -> CPUParticles2D:
	var p := CPUParticles2D.new()
	p.amount = 14
	p.lifetime = 0.8
	p.local_coords = false
	p.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE
	p.emission_rect_extents = Vector2(16, 5)
	p.position = Vector2(0, 5)
	p.direction = Vector2(0, -1)
	p.gravity = Vector2(0, -6)
	p.initial_velocity_min = 2.0
	p.initial_velocity_max = 9.0
	p.scale_amount_min = 1.0
	p.scale_amount_max = 3.0
	p.color = Color(0.78, 0.68, 0.5, 0.65)
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 0.8))
	g.set_color(1, Color(1, 1, 1, 0))
	p.color_ramp = g
	return p
