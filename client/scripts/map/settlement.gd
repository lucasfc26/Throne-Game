extends Node2D
## Castelo ou vila no centro do territorio e as construcoes nos seus locais. Recria apenas quando os dados mudam.
const Kit := preload("res://scripts/panels/kit.gd")
const IDLE := ["idle0", "idle1", "idle2", "idle3"]
var territory_id := -1
var sprites: Array[Dictionary] = []
var _signature := 0

func sync(t: Dictionary, color: Color, parent: Node2D) -> void:
	territory_id = int(t.id)
	var signature := hash([t.buildings, t.ownerId, t.vis, t.center, t.sites, int(_population(t) / 150.0)])
	if signature == _signature:
		return
	_signature = signature
	for e in sprites:
		e.node.queue_free()
	sprites.clear()
	if t.vis == "unknown":
		return
	var has_castle := false
	var center := Vector2(t.center[0], t.center[1]) * 16.0 + Vector2(8, 14)
	var walls := 0
	for b: Dictionary in t.buildings:
		if b.type == "walls":
			walls = int(b.level)
	for b: Dictionary in t.buildings:
		if b.type == "castle":
			has_castle = true
			_add(parent, b, center, color)
			continue
		var site := int(b.get("site", -1))
		if site < 0 or site >= t.sites.size():
			continue
		var p := Vector2(t.sites[site][0], t.sites[site][1]) * 16.0 + Vector2(8, 14)
		_add(parent, b, p, color)
	if not has_castle:
		var stage := clampi(1 + int(_population(t) / 150.0), 1, 4)
		_add(parent, {"type": "village", "level": stage, "hp": 1, "maxHp": 1}, center, color)

static func _population(t: Dictionary) -> float:
	return float(t.population) if t.get("population") != null else 200.0

func _add(parent: Node2D, b: Dictionary, p: Vector2, color: Color) -> void:
	var id := str(b.type)
	var e: Dictionary = Art.manifest.buildings.get(id, {})
	var ratio := float(b.hp) / maxf(1.0, float(b.get("maxHp", b.hp)))
	var level := int(b.level)
	var building_now := int(b.get("roundsLeft", 0)) > 0
	var foot: Array = e.get("foot", [int(e.get("w", 16)) / 2, int(e.get("h", 16))])
	if level > 0 or not Art.has("buildings", "construction"):
		var s := Sprite2D.new()
		s.centered = false
		s.offset = -Vector2(foot[0], foot[1])
		s.position = p
		s.material = Art.team_material(color)
		parent.add_child(s)
		var state := "destroyed" if ratio <= 0.0 else ("damaged" if ratio < 0.55 else "")
		var frames: Array[Texture2D] = []
		if not e.has("levels"):
			frames.append(Kit.sheet(id, level - 1))
		elif state == "":
			for i in 4:
				frames.append(Art.building(id, level, IDLE[i]))
		else:
			frames.append(Art.building(id, level, state))
		s.texture = frames[0]
		sprites.append({"node": s, "frames": frames, "phase": randi() % 4})
		if state != "":
			var smoke: AnimatedSprite2D = Art.sprite("effects", "smoke", Color.WHITE, "default")
			smoke.position = p + Vector2(4, -float(foot[1]) * 0.55)
			smoke.z_index = 1
			parent.add_child(smoke)
			sprites.append({"node": smoke, "frames": [], "phase": 0})
	if building_now and Art.has("buildings", "construction"):
		var c: Dictionary = Art.manifest.buildings.construction
		var s := Sprite2D.new()
		s.centered = false
		s.offset = -Vector2(c.foot[0], c.foot[1])
		s.position = p + Vector2(0, 0.5)
		s.texture = Kit.sheet("construction", clampi(3 - int(b.roundsLeft), 0, 3))
		s.modulate.a = 1.0 if level == 0 else 0.92
		parent.add_child(s)
		sprites.append({"node": s, "frames": [], "phase": 0})

func tick(step: int) -> void:
	for e in sprites:
		if e.frames.size() > 1:
			(e.node as Sprite2D).texture = e.frames[(step + int(e.phase)) % 4]
