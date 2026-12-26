extends RefCounted
## Coreografia: transforma os quadros do motor em trajetorias, disparos, impactos e mortes, tudo pre-calculado e deterministico.
## O visualizador apenas amostra este resultado em qualquer instante T, para frente ou para tras.
const Layout := preload("res://scripts/battle/battle_layout.gd")
const Data := preload("res://scripts/battle/battle_data.gd")
const PRE := 3
const TAIL := 5
const S := 4
const TICK := 1.1
enum Mode { IDLE, READY, FIGHT, CLIMB, FLEE, CHEER, KNEEL, WORK }
enum Zone { FORM, SITE_FIELD, SITE_WALL, SITE_CITY, WALL, FOOT, KEEP, RESERVE, FLEE, CITY, RAM }
const SPEED := {"melee": 105.0, "spear": 100.0, "ranged": 100.0, "cavalry": 215.0, "siege": 62.0}
const ORDER := {"spear": 0, "melee": 1, "cavalry": 2, "ranged": 3, "siege": 4}

## Quantos inimigos cabem em volta de cada criatura; soldados comuns: 5
const CROWD := {"dragon": 18, "troll": 9}

class Actor:
	var id := 0
	var group := -1
	var side := 0
	var unit := ""
	var cat := ""
	var born := -INF
	var die := INF
	var die_vec := Vector2.ZERO
	var die_drop := false
	var pos := Vector2.ZERO
	var h := 0.0
	var goal := Vector2.ZERO
	var goal_h := 0.0
	var speed := 100.0
	var inside := false
	var via := Vector2.INF
	var mode := 0
	var look := 0
	var lane := -1
	var lane_slot := 0
	var foe := -1
	var next_attack := 0.0
	var track := PackedVector2Array()
	var high := PackedFloat32Array()
	var modes := PackedByteArray()
	var faces := PackedByteArray()
	var attacks := PackedFloat32Array()
	var hits := PackedFloat32Array()

var data: Data
var map: Layout
var actors: Array[Actor] = []
var by_group: Array = []
var generals := {}
var shots: Array = []
var fx: Array = []
var lasting: Array[Dictionary] = []
var shakes: Array[Vector2] = []
var flashes: Array[Vector2] = []
var moments: Array[Dictionary] = []
var sounds: Array[Dictionary] = []
var segment_events: Array[Dictionary] = []
var gate_events: Array[Dictionary] = []
var castle_events: Array[Dictionary] = []
var gate_open_at := INF
var gate_broken_at := INF
var breach_at := INF
var castle_falls_at := INF
var climb_at := INF
## Pontos da muralha onde o fosso foi coberto
var crossings: PackedFloat32Array = []
var capture_at := INF
var focus: Array[Vector3] = []
var front: Array[Vector2] = []

var _zone: PackedInt32Array = []
## 0 = lutando, 1 = em fuga, 2 = rendido
var _fled: PackedByteArray = []
## Ultimo quadro em que o grupo ainda age: uma debandada so vira fuga se ele nao volta a lutar
var _last_act: PackedInt32Array = []
var _entered: PackedByteArray = []
var _climbed: PackedByteArray = []
var _climb_started := false
var _acts: Array = []
var _stage := "march"
var _tick := 0
var _live: Array = []
var _mid_shift := 0.0
var _wall_level_hits := 0
var _forms := {}

func _init(d: Data, m: Layout) -> void:
	data = d
	map = m
	for i in PRE + data.n + TAIL + 1:
		shots.append([])
		fx.append([])
	_zone.resize(data.groups.size())
	_fled.resize(data.groups.size())
	_entered.resize(data.groups.size())
	_climbed.resize(data.groups.size())
	_last_act.resize(data.groups.size())
	for i in data.n:
		for a: Dictionary in data.actions[i]:
			for r in [a.get("from"), a.get("to")]:
				if _gi(r) >= 0:
					_last_act[_gi(r)] = i
	_find_openings()
	for g in data.groups.size():
		var list: Array[Actor] = []
		by_group.append(list)
	for i in range(-PRE, data.n + TAIL):
		_plan(i)
	sounds.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return x.t < y.t)
	moments.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return x.t < y.t)

func t_end() -> float:
	return float(data.n + TAIL)

func _find_openings() -> void:
	if map.walls and data.n > 0:
		if data.wall[0] <= 0.0:
			breach_at = -99.0
		if data.gate[0] <= 0.0:
			gate_broken_at = -99.0
	for i in data.n:
		for a: Dictionary in data.actions[i]:
			match str(a.k):
				"climb": climb_at = minf(climb_at, i - 0.6)
				"gate_broken": gate_broken_at = minf(gate_broken_at, i + 0.7)
				"wall_broken": breach_at = minf(breach_at, i + 0.72)
				"castle_falls": castle_falls_at = minf(castle_falls_at, i + 0.6)
		if map.walls and data.gate[0] > 0.0 and data.gate[i + 1] <= 0.0:
			gate_broken_at = minf(gate_broken_at, i + 0.7)
		if map.walls and data.wall[0] > 0.0 and data.wall[i + 1] <= 0.0:
			breach_at = minf(breach_at, i + 0.72)
	gate_open_at = gate_broken_at
	if climb_at < INF:
		crossings.append_array([323.0, 378.0, 448.0])
	for g in data.groups.size():
		if data.groups[g].unit == "siege_tower":
			climb_at = minf(climb_at, _siege_start() + 0.6)
			crossings = [323.0, 378.0, 448.0]
	if breach_at < INF:
		crossings.append(map.BREACH_Y + 4.0)

func _siege_start() -> float:
	for c: Dictionary in data.chapters:
		if c.stage == "siege":
			return float(c.from)
	return INF

# --- planejamento de um tique -------------------------------------------------------------------

func _plan(i: int) -> void:
	_tick = i
	_acts = data.actions[i] if i >= 0 and i < data.n else []
	_stage = data.stages[clampi(i, 0, data.n - 1)] if data.n > 0 else "result"
	if i >= data.n:
		_stage = "result"
	_live.clear()
	for g in data.groups.size():
		_spawn(g, i)
		_live.append(by_group[g].filter(func(x: Actor) -> bool: return x.die == INF))
	if i == -PRE:
		_make_generals()
	_read_actions()
	_set_zones()
	_set_goals()
	for a in actors:
		if a.die == INF:
			if a.track.is_empty():
				_record(a)
			for s in S:
				_step(a, i + float(s) / S)
	_fight(i)
	_structures(i)
	_special(i)
	_focus(i)

func _spawn(g: int, i: int) -> void:
	var want: int = data.sprites(g, clampi(i, 0, data.n)) if i < 0 else data.sprites(g, mini(i + 1, data.n))
	var list: Array = by_group[g]
	var alive := 0
	for a: Actor in list:
		if a.die == INF:
			alive += 1
	var info: Dictionary = data.groups[g]
	while alive < want:
		var a := Actor.new()
		a.id = actors.size()
		a.group = g
		a.side = 0 if info.side == "a" else 1
		a.unit = info.unit
		a.cat = info.category
		a.look = 1 if a.side == 0 else -1
		a.speed = SPEED[a.cat] * lerpf(0.9, 1.12, data.rnd(a.id, 1))
		if i > -PRE:
			a.born = i + 0.05 + data.rnd(a.id, 2) * 0.5
		a.next_attack = data.rnd(a.id, 3)
		_place(a, list.size(), i)
		for s in (i + PRE) * S:
			_record(a)
		actors.append(a)
		list.append(a)
		alive += 1

func _place(a: Actor, slot: int, i: int) -> void:
	var info: Dictionary = data.groups[a.group]
	var y := lerpf(map.TOP, map.BOTTOM, data.rnd(a.id, 4))
	if a.side == 0:
		a.pos = Vector2(-60.0 - data.rnd(a.id, 5) * 200.0, y)
		return
	if not map.walls:
		a.pos = Vector2((map.castle.x - 120.0 if map.fort else map.width + 60.0) + data.rnd(a.id, 5) * 200.0, y)
		if data.dungeon:
			a.pos.x = map.center + 330.0 + data.rnd(a.id, 5) * 160.0
		return
	a.inside = true
	if info.post == "walls":
		var p := _wall_slot(slot)
		a.pos = p[0]
		a.h = p[1]
	elif info.post == "field" and i <= 0:
		a.pos = Vector2(map.wall_x(y) - 70.0 - data.rnd(a.id, 5) * 60.0, y)
		a.inside = false
	else:
		a.pos = map.castle + Vector2(-40.0 - data.rnd(a.id, 5) * 60.0, 14.0 + data.rnd(a.id, 6) * 50.0)

func _make_generals() -> void:
	for side in 2:
		var id := "a" if side == 0 else "d"
		if data.general(id).is_empty():
			continue
		var a := Actor.new()
		a.id = actors.size()
		a.side = side
		a.unit = "general"
		a.cat = "cavalry"
		a.look = 1 if side == 0 else -1
		a.speed = 190.0
		a.pos = Vector2(-90, map.MID) if side == 0 else (map.castle + Vector2(-70, 40) if map.fort else Vector2(map.width + 90, map.MID))
		a.inside = map.inside(a.pos)
		actors.append(a)
		generals[id] = a

func _gi(ref: Variant) -> int:
	return int(data.index.get(str(ref), -1))

func _read_actions() -> void:
	for a: Dictionary in _acts:
		var g := _gi(a.get("from"))
		var target := _gi(a.get("to"))
		match str(a.k):
			"rout", "surrender", "morale_break":
				var r := str(a.get("from", a.get("to", "")))
				for q in data.groups.size():
					if (q == _gi(r) or data.groups[q].side == r) and _last_act[q] <= _tick:
						_fled[q] = 2 if str(a.k) == "surrender" else 1
			"rally":
				for q in data.groups.size():
					if q == g or q == target or (g < 0 and target < 0) or data.groups[q].side in [a.get("from"), a.get("to")]:
						_fled[q] = 0
			"enter":
				for q in data.groups.size():
					if data.groups[q].side == "a" and data.groups[q].category != "siege":
						_entered[q] = 1
				if gate_open_at > _tick + 0.1 and breach_at > _tick + 0.9:
					gate_open_at = minf(gate_open_at, _tick + 0.15)
			"climb":
				_climb_started = true
				if g >= 0:
					_climbed[g] = 1

func _has(g: int, kinds: Array, as_target := true) -> bool:
	for a: Dictionary in _acts:
		if str(a.k) in kinds and (_gi(a.get("from")) == g or (as_target and _gi(a.get("to")) == g)):
			return true
	return false

func _late() -> bool:
	return _stage in ["invasion", "inner", "keep"]

## Atiradores e maquinas ficam na retaguarda enquanto houver quem lute na frente.
func _in_melee(g: int) -> bool:
	var info: Dictionary = data.groups[g]
	if info.category == "siege" or not _has(g, ["melee", "charge"]):
		return false
	if info.category != "ranged":
		return true
	for q in data.groups.size():
		if data.groups[q].side == info.side and not data.groups[q].category in ["ranged", "siege"] and not _live[q].is_empty() and _has(q, ["melee", "charge"]) and _fled[q] == 0:
			return false
	return true

func _set_zones() -> void:
	for g in data.groups.size():
		var info: Dictionary = data.groups[g]
		var fights := _in_melee(g)
		var z := Zone.FORM
		if _fled[g] == 1:
			z = Zone.FLEE
		elif _fled[g] == 2 or (_stage == "result" and _tick > 0):
			z = _zone[g]
			if z == Zone.SITE_FIELD:
				z = Zone.FORM
			elif z == Zone.SITE_CITY:
				z = Zone.CITY
			elif z == Zone.SITE_WALL and _open_now():
				z = Zone.CITY
		elif not map.fort or (not map.walls and _stage != "keep"):
			z = Zone.SITE_FIELD if fights else Zone.FORM
		elif info.side == "a":
			if info.category == "siege":
				if info.unit == "ram" and _stage == "siege" and gate_open_at > _tick:
					z = Zone.RAM
				elif info.unit == "siege_tower" and _stage in ["siege", "invasion", "inner", "keep"]:
					z = Zone.FOOT
			elif _entered[g] or (_late() and _open_now()):
				z = Zone.SITE_CITY if fights else Zone.CITY
			elif _stage == "siege":
				var foot: bool = info.category in ["melee", "spear"]
				z = Zone.SITE_WALL if foot and (_climbed[g] or _climb_started or fights) else Zone.FORM
			else:
				z = Zone.SITE_FIELD if fights else Zone.FORM
		elif info.post == "keep":
			z = Zone.SITE_CITY if fights and _stage == "keep" else Zone.KEEP
		elif _stage in ["march", "recon", "clash"]:
			if info.post == "field":
				z = Zone.SITE_FIELD if fights else Zone.FORM
			else:
				z = Zone.WALL if info.post == "walls" else Zone.RESERVE
		elif _stage == "siege":
			z = Zone.RESERVE if info.post == "reserve" else Zone.WALL
		elif _stage == "invasion" and info.category == "ranged" and info.post != "reserve":
			z = Zone.WALL
		elif info.post == "reserve" and _stage == "invasion":
			z = Zone.RESERVE
		else:
			z = Zone.SITE_CITY if fights else Zone.CITY
		_zone[g] = z

func _open_now() -> bool:
	return gate_open_at < _tick + 1.0 or breach_at < _tick + 1.0

# --- objetivos ----------------------------------------------------------------------------------

func _front_line(side: int) -> Vector2:
	var p := smoothstep(0.0, 1.0, clampf((_tick + PRE + 1.0) / float(PRE + _march_len()), 0.0, 1.0))
	var sgn := -1.0 if side == 0 else 1.0
	if not map.walls:
		var gap := 175.0
		if _stage in ["clash", "result"]:
			gap = 118.0 if _ranged_only() else 66.0
		var x := map.center + sgn * gap + _mid_shift
		if _stage == "march":
			x = map.center + 175.0 if data.dungeon and side == 1 else lerpf(map.center + sgn * 860.0, x, p)
		return Vector2(x, 0.35)
	if side == 1:
		return Vector2(map.center + (62.0 if _stage == "clash" and not _ranged_only() else 105.0), 1.6)
	match _stage:
		"march": return Vector2(lerpf(-140.0, map.center - 215.0, p), 0.6)
		"recon": return Vector2(map.center - 175.0, 1.2)
		"clash": return Vector2(map.center - (118.0 if _ranged_only() else 58.0), 1.6)
	return Vector2(map.wall_mid - 165.0, 1.9)

## Os primeiros quadros do choque sao so de flechas; as linhas ainda nao se tocaram.
func _ranged_only() -> bool:
	for a: Dictionary in _acts:
		if str(a.k) in ["melee", "charge"]:
			return false
	return _tick < data.n and _stage == "clash"

func _march_len() -> int:
	return maxi(1, data.chapters[0].to if data.chapters.size() and data.chapters[0].stage == "march" else 1)

func _set_goals() -> void:
	var pools := {}
	for site in [Zone.SITE_FIELD, Zone.SITE_WALL, Zone.SITE_CITY]:
		pools[site] = [[], []]
	var form: Array = [[], []]
	var city: Array = [[], []]
	for g in data.groups.size():
		var side := 0 if data.groups[g].side == "a" else 1
		for a: Actor in _live[g]:
			a.mode = Mode.READY if _stage != "march" else Mode.IDLE
			a.foe = -1
			a.goal_h = 0.0
			a.look = 1 if side == 0 else -1
			match _zone[g]:
				Zone.FORM: form[side].append(a)
				Zone.SITE_FIELD, Zone.SITE_WALL, Zone.SITE_CITY: pools[_zone[g]][side].append(a)
				Zone.WALL: _goal_wall(a)
				Zone.CITY, Zone.KEEP, Zone.RESERVE: city[side].append(a)
				Zone.FOOT: _goal_foot(a, g)
				Zone.RAM: _goal_ram(a, g)
				Zone.FLEE: _goal_flee(a)
	_goal_climbers(pools[Zone.SITE_WALL][0])
	for site in [Zone.SITE_FIELD, Zone.SITE_CITY]:
		var pa: Array = pools[site][0]
		var pd: Array = pools[site][1]
		if pa.is_empty() or pd.is_empty():
			(form if site == Zone.SITE_FIELD else city)[0].append_array(pa)
			(form if site == Zone.SITE_FIELD else city)[1].append_array(pd)
			continue
		for side in 2:
			var most := 0
			for a: Actor in pools[site][1 - side]:
				most += int(CROWD.get(a.unit, 5))
			var pool: Array = pools[site][side]
			if pool.size() > most:
				pool.sort_custom(func(x: Actor, y: Actor) -> bool: return x.id < y.id if (x.lane >= 0) == (y.lane >= 0) else x.lane >= 0)
				for a: Actor in pool.slice(most):
					a.lane = -1
				(form if site == Zone.SITE_FIELD else city)[side].append_array(pool.slice(most))
				pool.resize(most)
		_goal_lanes(pa, pd, site)
	for side in 2:
		_goal_formation(form[side], side)
		_goal_city(city[side], side)
	if _stage == "recon":
		_goal_scouts(form[0])
	_goal_generals()
	if _tick >= data.n or _stage == "result":
		_goal_cheer()

func _goal_wall(a: Actor) -> void:
	var p := _wall_slot((by_group[a.group] as Array).find(a) + _wall_offset(a.group))
	a.goal = p[0]
	a.goal_h = p[1]
	a.look = -1

func _wall_offset(g: int) -> int:
	var off := 0
	for q in g:
		if data.groups[q].post == "walls" and data.groups[q].side == "d":
			off += data.max_sprites(q)
	return off

var _slots: Array = []
## Lugares no adarve, do mais visivel para o menos: [posicao, altura]
func _wall_slot(k: int) -> Array:
	if _slots.is_empty():
		for row in 2:
			var ys: Array[float] = []
			var y := map.FAR_Y + 12.0 + row * 3.0
			while y < map.CORNER_Y - 14.0:
				if map.on_solid_wall(y, breach_at < INF):
					ys.append(y)
				y += 7.0
			# do centro para as pontas
			ys.sort_custom(func(p: float, q: float) -> bool: return absf(p - 390.0) < absf(q - 390.0))
			for v in ys:
				_slots.append([map.walkway(v, row), map.wall_height])
		for c in 40:
			_slots.append([Vector2(map.corner().x + 30.0 + c * 17.0, map.CORNER_Y - 4.0), map.wall_height])
	return _slots[k % _slots.size()]

func _goal_formation(list: Array, side: int) -> void:
	if list.is_empty():
		return
	var line := _front_line(side)
	var dir := -1.0 if side == 0 else 1.0
	var key := "%d|%s|%d" % [side, _stage, _tick / 5]
	if _forms.get(side, "") != key:
		_forms[side] = key
		list.sort_custom(func(x: Actor, y: Actor) -> bool:
			var ox: int = ORDER[x.cat] * 100 + x.group
			var oy: int = ORDER[y.cat] * 100 + y.group
			return x.id < y.id if ox == oy else ox < oy)
		var foot := 0
		var horse := 0
		var bow := 0
		var engine := 0
		var foot_total := list.filter(func(x: Actor) -> bool: return x.cat in ["melee", "spear"]).size()
		var rows := 8
		var foot_cols := ceili(foot_total / float(rows))
		for a: Actor in list:
			var col := 0.0
			var y := 0.0
			match a.cat:
				"melee", "spear":
					y = lerpf(map.TOP + 26, map.BOTTOM - 26, (foot % rows + 0.5) / rows)
					col = 18.0 * (foot / rows) + (9.0 if foot % 2 else 0.0)
					foot += 1
				"ranged":
					y = lerpf(map.TOP + 20, map.BOTTOM - 20, (bow % rows + 0.5) / rows)
					col = 18.0 * foot_cols + 30.0 + 18.0 * (bow / rows) + (8.0 if bow % 2 else 0.0)
					bow += 1
				"cavalry":
					var top := horse % 2 == 0
					var r := (horse / 2) % 2
					y = (map.TOP + 2 + r * 15) if top else (map.BOTTOM + 4 - r * 15)
					col = 34.0 * (horse / 4) + r * 14.0
					horse += 1
				_:
					y = lerpf(map.TOP + 14, map.BOTTOM - 4, ((engine * 2) % 5 + 0.5) / 5.0)
					col = 18.0 * foot_cols + 110.0 + 18.0 * ceili(bow / float(rows)) + 64.0 * (engine / 3) + 22.0 * (engine % 2)
					engine += 1
			a.via = Vector2.INF
			a.lane = -1
			a.goal = Vector2(col, y)
			_form_slot[a.id] = Vector2(col, y)
	for a: Actor in list:
		var slot: Vector2 = _form_slot.get(a.id, Vector2(60, map.MID))
		var jitter := Vector2(data.rnd(a.id, 7) - 0.5, data.rnd(a.id, 8) - 0.5) * Vector2(11.0, 7.0)
		var x := line.x + dir * slot.x + (slot.y - map.MID) * line.y
		a.goal = Vector2(x, slot.y) + jitter
		if map.walls and side == 0:
			a.goal.x = minf(a.goal.x, map.wall_x(a.goal.y) - map.bank - 30.0)
		elif map.walls:
			a.goal.x = minf(a.goal.x, map.wall_x(a.goal.y) - map.bank)
		if a.cat == "siege" and side == 0 and map.fort and _stage in ["siege", "invasion", "inner", "keep"]:
			a.mode = Mode.WORK

var _form_slot := {}

## Batedores: alguns cavaleiros (ou infantes) avancam ate perto do inimigo e voltam a linha.
func _goal_scouts(list: Array) -> void:
	var riders := list.filter(func(x: Actor) -> bool: return x.cat == "cavalry")
	if riders.is_empty():
		riders = list.filter(func(x: Actor) -> bool: return x.cat in ["melee", "spear"])
	for k in mini(3, riders.size()):
		var a: Actor = riders[k]
		var y := 330.0 + k * 52.0
		a.goal = Vector2((map.center + 10.0 if map.walls else map.center + 70.0) + (y - map.MID) * (1.6 if map.walls else 0.35), y)

func _goal_city(list: Array, side: int) -> void:
	if list.is_empty():
		return
	var base := _city_mid() + (-62.0 if side == 0 else 62.0)
	if _stage in ["march", "recon", "clash", "siege"]:
		base = map.wall_mid + 230.0
	if side == 1 and _stage == "keep":
		base = map.castle.x - 82.0
	var dir := -1.0 if side == 0 else 1.0
	var k := 0
	for a: Actor in list:
		var row := k % 6
		a.goal = Vector2(base + dir * (18.0 * (k / 6) + (8.0 if row % 2 else 0.0)), lerpf(336.0, 420.0, (row + 0.5) / 6.0)) + Vector2(data.rnd(a.id, 7) - 0.5, data.rnd(a.id, 8) - 0.5) * 8.0
		if side == 0:
			a.goal.x = maxf(a.goal.x, map.wall_x(a.goal.y) + 60.0)
		else:
			a.goal.x = clampf(a.goal.x, map.wall_x(a.goal.y) + 60.0, map.width - 60.0)
		k += 1

func _city_mid() -> float:
	match _stage:
		"invasion": return map.wall_mid + 210.0
		"inner": return map.wall_mid + 320.0
	return map.castle.x - 150.0

func _goal_foot(a: Actor, g: int) -> void:
	var k := (by_group[g] as Array).find(a)
	var y := map.siege_spots[(k + g) % map.siege_spots.size()]
	a.goal = Vector2(map.wall_x(y) - 24.0 - 40.0 * (k / 3), y + 5.0)
	a.mode = Mode.WORK

func _goal_ram(a: Actor, g: int) -> void:
	var k := (by_group[g] as Array).find(a)
	a.goal = Vector2(map.wall_x(map.GATE_Y) - 30.0 - 46.0 * k, map.GATE_Y + 9.0 + 7.0 * k)
	a.mode = Mode.WORK if _has(g, ["ram"], false) else Mode.READY

func _goal_flee(a: Actor) -> void:
	a.mode = Mode.FLEE
	a.lane = -1
	if a.side == 0:
		a.goal = Vector2(-140.0 - data.rnd(a.id, 9) * 120.0, lerpf(map.TOP, map.BOTTOM, data.rnd(a.id, 10)))
		a.look = -1
	else:
		a.look = 1
		a.goal = Vector2(map.width + 140.0 + data.rnd(a.id, 9) * 120.0, lerpf(map.TOP, map.BOTTOM, data.rnd(a.id, 10)))
		if map.fort:
			a.goal.y = lerpf(372.0, 430.0, data.rnd(a.id, 10))

## Escaladores: sobem ate 12 por vez e lutam no adarve; o resto aguarda ao pe das escadas.
func _goal_climbers(list: Array) -> void:
	var up := 0
	var defenders: Array = []
	for g in data.groups.size():
		if _zone[g] == Zone.WALL:
			defenders.append_array(_live[g])
	defenders = defenders.filter(func(d: Actor) -> bool: return d.pos.y < map.CORNER_Y - 8.0)
	for a: Actor in list:
		var y: float = map.ladders[a.id % map.ladders.size()]
		if up < 14 and data.rnd(a.id, 11) < 0.75 or a.h > 4.0:
			up += 1
			a.goal_h = map.wall_height
			a.goal = map.walkway(y + (data.rnd(a.id, 12) - 0.5) * 12.0, up % 2)
			a.mode = Mode.CLIMB
			if a.h >= map.wall_height - 1.0 and not defenders.is_empty():
				var foe: Actor = defenders[a.id % defenders.size()]
				for d: Actor in defenders:
					if absf(d.pos.y - a.pos.y) < absf(foe.pos.y - a.pos.y):
						foe = d
				a.foe = foe.id
				foe.foe = a.id
				a.mode = Mode.FIGHT
				foe.mode = Mode.FIGHT
				a.look = 1 if foe.pos.x > a.pos.x else -1
				foe.look = -a.look
				a.goal = map.walkway(clampf(foe.pos.y - 5.0 * a.look, map.FAR_Y + 8.0, map.CORNER_Y - 12.0), 1)
		else:
			var r := data.rnd(a.id, 13)
			a.goal = Vector2(0, y + 6.0 + (data.rnd(a.id, 14) - 0.5) * 30.0)
			a.goal.x = map.wall_x(a.goal.y) - map.bank - r * 54.0

## Duelos: pares em "raias" espalhadas em torno da linha de choque.
func _goal_lanes(pa: Array, pd: Array, site: int) -> void:
	var total := pa.size() + pd.size()
	if site == Zone.SITE_FIELD:
		_mid_shift = clampf(_mid_shift + (pa.size() - pd.size()) / float(total) * 16.0, -110.0, 110.0)
	var lanes := clampi(mini(pa.size(), pd.size()), 1, 44)
	var top := map.TOP + 4.0
	var bottom := map.BOTTOM
	var mid := map.center + _mid_shift
	var skew := 1.6 if map.walls else 0.35
	if site == Zone.SITE_CITY:
		top = 330.0
		bottom = 428.0
		mid = _city_mid()
		skew = 0.0
	var rows := mini(lanes, 11 if site == Zone.SITE_FIELD else 6)
	var cols := ceili(lanes / float(rows))
	var first := {}
	for side in 2:
		var list: Array = pa if side == 0 else pd
		var cap := ceili(list.size() / float(lanes))
		var used := PackedInt32Array()
		used.resize(lanes)
		var waiting: Array = []
		for a: Actor in list:
			if a.lane >= 0 and a.lane < lanes and used[a.lane] < cap:
				a.lane_slot = used[a.lane]
				used[a.lane] += 1
			else:
				waiting.append(a)
		var cursor := 0
		for depth in range(0, cap):
			for l in lanes:
				if cursor < waiting.size() and used[l] <= depth and used[l] < cap:
					waiting[cursor].lane = l
					waiting[cursor].lane_slot = used[l]
					used[l] += 1
					cursor += 1
		for a: Actor in list:
			if a.lane_slot == 0:
				first[a.lane * 2 + side] = a.id
	for side in 2:
		var dir := -1.0 if side == 0 else 1.0
		for a: Actor in (pa if side == 0 else pd):
			var l := a.lane
			if l < 0:
				continue
			var row := (l * 5) % rows if rows % 5 else (l * 3) % rows
			var y := lerpf(top, bottom, (row + 0.5) / rows) + (data.rnd(l, 21) - 0.5) * 8.0
			var x := mid + ((l / rows) - (cols - 1) * 0.5) * 58.0 + (data.rnd(l, 22) - 0.5) * 48.0 + (y - map.MID) * skew
			if site == Zone.SITE_CITY:
				x = maxf(x, map.wall_x(y) + 74.0)
			var reach := 11.0 if a.cat != "cavalry" else 15.0
			if a.cat == "spear":
				reach = 14.0
			if a.unit in ["troll", "dragon"]:
				reach = 24.0
			var slot := a.lane_slot
			var off := Vector2(reach, 0) if slot == 0 else Vector2(reach + 5.0 + 11.0 * (slot / 2), 9.0 if slot % 2 else -9.0)
			var giant: int = first.get(l * 2 + (1 - side), -1)
			if giant >= 0 and CROWD.has(actors[giant].unit):
				# cerca o gigante em arcos
				var ring := slot / 9
				var angle := lerpf(-1.75, 1.75, (slot % 9 + 0.5) / 9.0) * (1.0 if slot % 2 else -1.0)
				var wide := (38.0 if actors[giant].unit == "dragon" else 24.0) + ring * 20.0
				off = Vector2(cos(angle) * wide, sin(angle) * wide * 0.62)
			a.goal = Vector2(x + dir * off.x, clampf(y + off.y, map.TOP - 4.0, map.BOTTOM + 8.0))
			a.mode = Mode.FIGHT
			a.foe = first.get(l * 2 + (1 - side), -1)

func _goal_generals() -> void:
	for id in generals:
		var a: Actor = generals[id]
		if a.die < INF:
			continue
		var side := a.side
		var sgn := -1.0 if side == 0 else 1.0
		var mode := Mode.READY
		a.look = 1 if side == 0 else -1
		var routed := true
		for g in data.groups.size():
			if data.groups[g].side == id and _fled[g] != 1 and _live[g].size() > 0:
				routed = false
		if routed and _tick >= 0:
			_goal_flee(a)
			continue
		if map.fort and side == 1:
			a.goal = map.castle + Vector2(-74.0, 34.0) if _stage != "siege" else Vector2(map.wall_mid + 190.0, 380.0)
		elif map.fort and _late() and _open_now() and _entered.has(1):
			a.goal = Vector2(_city_mid() - 125.0, 392.0)
		else:
			var line := _front_line(side)
			var back := 92.0 if _stage != "march" else -26.0
			a.goal = Vector2(line.x + sgn * back + (map.MID - map.MID) * line.y, map.MID + 6.0)
		a.mode = mode

func _goal_cheer() -> void:
	var win := 0 if data.winner() == "a" else 1
	for a in actors:
		if a.die == INF and a.side == win and a.mode != Mode.FLEE:
			a.mode = Mode.CHEER
		elif a.die == INF and a.group >= 0 and _fled[a.group] == 2:
			a.mode = Mode.KNEEL

# --- movimento ----------------------------------------------------------------------------------

func _record(a: Actor) -> void:
	a.track.append(a.pos)
	a.high.append(a.h)
	a.modes.append(a.mode)
	a.faces.append(1 if a.look >= 0 else 0)

func _step(a: Actor, t: float) -> void:
	var reach := a.speed / S
	if a.mode == Mode.FLEE:
		reach *= 1.25
	elif _stage == "march":
		reach = maxf(reach, a.pos.distance_to(a.goal) / (S * 2.0))
	elif a.mode == Mode.FIGHT and a.cat == "cavalry":
		reach *= 1.25
	if _late() and a.pos.distance_squared_to(a.goal) > 25000.0:
		reach *= 1.45
	if t < a.born:
		_record(a)
		return
	var target := a.goal
	if map.walls:
		target = _route(a, target)
	# subir ou descer da muralha acontece junto a ela
	if absf(a.h - a.goal_h) > 0.5 and target == a.goal:
		var near := absf(map.wall_x(a.pos.y) - a.pos.x) < 34.0
		if a.goal_h > a.h:
			if near:
				a.h = move_toward(a.h, a.goal_h, map.wall_height / (S * 1.1))
				a.pos = a.pos.move_toward(Vector2(map.wall_x(a.pos.y) + (12.0 if a.inside else -5.0), a.pos.y), 4.0)
				if a.h < a.goal_h - 0.5:
					_record(a)
					return
			else:
				var y := clampf(a.goal.y, map.FAR_Y + 6.0, map.CORNER_Y - 8.0)
				target = Vector2(map.wall_x(y) + (22.0 if a.inside else -10.0), y)
		else:
			a.h = move_toward(a.h, a.goal_h, map.wall_height / (S * 0.8))
			a.pos += Vector2(5, -2)
			_record(a)
			return
	var before := a.pos
	a.pos = a.pos.move_toward(target, reach)
	if absf(a.pos.x - before.x) > 5.0:
		a.look = 1 if a.pos.x > before.x else -1
	elif a.foe >= 0:
		var foe := actors[a.foe]
		a.look = 1 if foe.pos.x > a.pos.x else -1
	elif a.mode != Mode.FLEE:
		a.look = 1 if a.side == 0 else -1
	_record(a)

## Quem esta do outro lado da muralha passa pelo portao ou pela brecha.
func _route(a: Actor, target: Vector2) -> Vector2:
	if a.goal_h > 0.0 or a.h > 0.5:
		a.inside = a.inside if a.h <= 0.5 else a.side == 1 or a.goal_h <= 0.0
		return target
	if a.via != Vector2.INF:
		if a.pos.distance_to(a.via) > 8.0:
			return a.via
		a.via = Vector2.INF
	if map.inside(target) == a.inside:
		return target
	var y := map.GATE_Y
	if a.side == 0 and breach_at <= _tick + 1.0 and (gate_open_at > _tick + 1.0 or a.id % 5 < 3):
		y = map.BREACH_Y
	var door := map.passage(y)
	var near: Vector2 = door[1] if a.inside else door[0]
	near += Vector2(0, (data.rnd(a.id, 15) - 0.5) * 12.0)
	if a.pos.distance_to(near) > 26.0:
		return near
	var opening := breach_at if y == map.BREACH_Y else gate_open_at
	if a.side == 0 and opening > _tick + 0.9:
		return a.pos
	a.via = (door[0] if a.inside else door[1]) + Vector2(0, (data.rnd(a.id, 15) - 0.5) * 8.0)
	a.inside = not a.inside
	return a.via

func at(a: Actor, t: float) -> Vector2:
	var s := clampf((t + PRE) * S, 0.0, a.track.size() - 1.0)
	var i := int(s)
	return a.track[i] if i + 1 >= a.track.size() else a.track[i].lerp(a.track[i + 1], s - i)

func height(a: Actor, t: float) -> float:
	var s := clampf((t + PRE) * S, 0.0, a.high.size() - 1.0)
	var i := int(s)
	return a.high[i] if i + 1 >= a.high.size() else lerpf(a.high[i], a.high[i + 1], s - i)

# --- combate: disparos, golpes e baixas ---------------------------------------------------------

func add_fx(kind: String, t: float, p: Vector2, h := 0.0, size := 1.0) -> void:
	var b := clampi(floori(t) + PRE, 0, fx.size() - 1)
	fx[b].append({"k": kind, "t": t, "p": p, "h": h, "z": size, "s": fx[b].size() * 131 + b * 7919})

func add_lasting(kind: String, t: float, p: Vector2, h := 0.0, size := 1.0, until := INF) -> void:
	lasting.append({"k": kind, "t": t, "p": p, "h": h, "z": size, "until": until, "s": lasting.size() * 977 + 13})

func sound(id: String, t: float) -> void:
	sounds.append({"id": id, "t": t})

func shake(t: float, amount: float) -> void:
	shakes.append(Vector2(t, amount))

func _shot(kind: String, t0: float, t1: float, p0: Vector2, h0: float, p1: Vector2, h1: float, arc: float) -> void:
	shots[clampi(floori(t0) + PRE, 0, shots.size() - 1)].append({"k": kind, "t0": t0, "t1": t1, "p0": p0, "h0": h0, "p1": p1, "h1": h1, "arc": arc, "s": shots.size() * 31 + int(p0.x)})

func _fight(i: int) -> void:
	var losses := {}
	if i >= 0 and i < data.n:
		for g in data.groups.size():
			var lost: int = _live[g].size() - data.sprites(g, i + 1)
			if lost > 0:
				losses[g] = _pick_victims(g, lost, i)
	var arrows := {}
	for a: Dictionary in _acts:
		match str(a.k):
			"shoot": _volley(i, _gi(a.get("from")), _gi(a.get("to")), str(a.get("to", "")), losses, arrows)
			"tower_shot": _tower_volley(i, _gi(a.get("to")), losses, arrows)
			"bombard": _bombard(i, a, losses, arrows)
			"trap": _trap(i, a, losses, arrows)
			"fire":
				if _gi(a.get("from")) >= 0:
					_volley(i, _gi(a.get("from")), _gi(a.get("to")), str(a.get("to", "")), losses, arrows)
				else:
					_burn(i, a)
			"charge": _charge(i, a)
	_blows(i)
	for g: int in losses:
		var victims: Array = losses[g]
		for v in victims.size():
			var a: Actor = victims[v]
			var when: float = arrows.get(a.id, i + 0.12 + 0.8 * (v + data.rnd(a.id, 30)) / victims.size())
			_kill(a, clampf(when, i + 0.02, i + 0.97), arrows.has(a.id))

func _pick_victims(g: int, count: int, i: int) -> Array:
	var list: Array = _live[g].duplicate()
	var keyed: Array = []
	for a: Actor in list:
		var w: float = data.rnd(a.id, 31, i)
		if a.mode == Mode.FIGHT and a.foe >= 0:
			w -= 0.6 if a.lane_slot == 0 else 0.3
		if a.mode == Mode.CLIMB:
			w -= 0.4
		keyed.append([w, a])
	keyed.sort_custom(func(x: Array, y: Array) -> bool: return x[0] < y[0])
	var out: Array = []
	for q in mini(count, keyed.size()):
		out.append(keyed[q][1])
	return out

func _kill(a: Actor, t: float, by_shot: bool) -> void:
	a.die = t
	var p := at(a, t)
	var h := height(a, t)
	var away := -1.0 if a.side == 0 else 1.0
	a.die_vec = Vector2(away * lerpf(5.0, 14.0, data.rnd(a.id, 32)), (data.rnd(a.id, 33) - 0.5) * 6.0)
	if h > 6.0:
		# cai para fora da muralha: escaladores sempre, defensores as vezes
		if a.side == 0 or data.rnd(a.id, 34) < 0.45:
			a.die_drop = true
			a.die_vec = Vector2(map.wall_x(p.y) - 16.0 - 14.0 * data.rnd(a.id, 35) - p.x, 7.0)
			add_fx("dust", t + 0.42, p + a.die_vec, 0.0, 0.7)
		else:
			a.die_vec = Vector2(2, 0)
	if a.cat == "siege":
		add_fx("explosion", t, p, 12.0, 0.8)
		add_fx("wood", t, p, 14.0, 1.0)
		add_lasting("fire", t + 0.1, p, 6.0, 0.9)
		add_lasting("smoke", t + 0.2, p, 18.0, 0.9)
		sound("explosion", t)
		return
	add_fx("blood", t, p, h + 12.0, 1.0)
	if not by_shot:
		add_fx("slash", t - 0.04, p, h + 13.0, 1.0)
	if data.rnd(a.id, 36) < 0.45 and not a.unit in ["dragon", "troll"]:
		add_lasting("weapon", t + 0.3, p + a.die_vec + Vector2(away * 10.0, 3.0), h if not a.die_drop else 0.0)
	if data.rnd(a.id, 37) < 0.35:
		sound("death", t)

func _sample(list: Array, count: int, salt: int) -> Array:
	if list.size() <= count:
		return list
	var out: Array = []
	var from := int(data.rnd(salt, 40, _tick) * list.size())
	for q in count:
		out.append(list[(from + q * list.size() / count) % list.size()])
	return out

func _volley(i: int, g: int, target: int, structure: String, losses: Dictionary, arrows: Dictionary) -> void:
	if g < 0:
		return
	var unit: String = data.groups[g].unit
	var kind := "bolt" if unit == "crossbowman" else ("fireball" if unit == "dragon" else "arrow")
	var shooters := _sample(_live[g], 16, g)
	var pool: Array = _live[target] if target >= 0 else []
	var pending: Array = (losses.get(target, []) as Array).filter(func(x: Actor) -> bool: return not arrows.has(x.id))
	var waves := 1 if unit == "crossbowman" or shooters.size() > 10 else 2
	var k := 0
	for wave in waves:
		for a: Actor in shooters:
			var t0 := i + 0.1 + wave * 0.36 + data.rnd(a.id, 41, i) * (0.2 if waves > 1 else 0.32)
			var p0 := at(a, t0)
			var h0 := height(a, t0) + 16.0
			var p1 := Vector2.ZERO
			var h1 := 0.0
			var victim: Actor = null
			if k < pending.size():
				victim = pending[k]
			var aim: Actor = victim
			if aim == null and not pool.is_empty():
				aim = pool[int(data.rnd(a.id, 42, i * 2 + wave) * pool.size())]
			if aim != null:
				p1 = at(aim, t0 + 0.35)
				h1 = height(aim, t0 + 0.35)
			elif structure in ["castle", "gate", "wall", "tower"]:
				p1 = _structure_point(structure, a.id)
				h1 = 24.0
			else:
				continue
			var t1 := t0 + clampf(p0.distance_to(p1) / 900.0, 0.22, 0.46)
			if victim != null:
				h1 += 10.0
				arrows[victim.id] = t1
			elif aim != null:
				p1 += Vector2((data.rnd(a.id, 43, i) - 0.5) * 46.0, (data.rnd(a.id, 44, i) - 0.5) * 22.0)
				if h1 > 2.0:
					p1 = Vector2(map.wall_x(p1.y) - 1.0, p1.y)
					h1 *= data.rnd(a.id, 45, i)
				if data.rnd(a.id, 46, i) < 0.3:
					aim.hits.append(t1)
			_shot(kind, t0, t1, p0, h0, p1, h1, clampf(p0.distance_to(p1) * 0.2, 14.0, 74.0))
			a.attacks.append(t0)
			if victim == null and kind != "fireball" and k % 2 == 0:
				add_lasting("stuck", t1, p1, h1, 1.0, t1 + 7.0)
			if kind == "fireball":
				add_fx("explosion", t1, p1, h1, 0.8)
				add_lasting("fire", t1, p1, 0.0, 0.6, t1 + 4.0)
			k += 1
			if k % 5 == 1:
				sound("bow" if kind != "fireball" else "dragon", t0)
				sound("arrow", t1)

func _tower_volley(i: int, target: int, losses: Dictionary, arrows: Dictionary) -> void:
	if target < 0 or not map.fort:
		return
	var tops: Array[Vector2] = map.towers.duplicate()
	if tops.is_empty():
		tops.append(Vector2(map.wall_x(map.GATE_Y), map.GATE_Y))
	var pool: Array = _live[target]
	var pending: Array = (losses.get(target, []) as Array).filter(func(x: Actor) -> bool: return not arrows.has(x.id))
	var k := 0
	for tw in tops.size():
		for q in 2:
			if pool.is_empty():
				return
			var t0 := i + 0.15 + 0.4 * data.rnd(tw, 50 + q, i)
			var victim: Actor = pending[k] if k < pending.size() else null
			var aim: Actor = victim if victim != null else pool[int(data.rnd(tw, 52 + q, i) * pool.size())]
			var p1 := at(aim, t0 + 0.35)
			var t1 := t0 + clampf(tops[tw].distance_to(p1) / 900.0, 0.2, 0.42)
			if victim != null:
				arrows[victim.id] = t1
			else:
				p1 += Vector2((data.rnd(tw, 54 + q, i) - 0.5) * 40.0, 6.0)
				add_lasting("stuck", t1, p1, height(aim, t1), 1.0, t1 + 14.0)
			_shot("arrow", t0, t1, tops[tw] + Vector2(-4, 0), map.wall_height + 34.0, p1, height(aim, t0) + (9.0 if victim else 0.0), 20.0)
			k += 1
	sound("bow", i + 0.2)

func _structure_point(id: String, salt: int) -> Vector2:
	match id:
		"gate": return Vector2(map.wall_x(map.GATE_Y) - 2.0, map.GATE_Y)
		"castle": return map.castle + Vector2((data.rnd(salt, 60, _tick) - 0.5) * 70.0, 2.0)
		"tower":
			return map.towers[salt % map.towers.size()] if not map.towers.is_empty() else Vector2(map.wall_x(map.GATE_Y), map.GATE_Y)
	# a pancadaria se concentra em torno da futura brecha
	var y := map.BREACH_Y + (data.rnd(salt, 61, _tick) - 0.5) * (60.0 if data.rnd(salt, 62, _tick) < 0.6 else 190.0)
	y = clampf(y, map.FAR_Y + 10.0, map.CORNER_Y - 10.0)
	return Vector2(map.wall_x(y) - 2.0, y)

func _bombard(i: int, act: Dictionary, losses: Dictionary, arrows: Dictionary) -> void:
	var g := _gi(act.get("from"))
	var to := str(act.get("to", "wall"))
	var target := _gi(to)
	var crews: Array = _sample(_live[g], 6, g) if g >= 0 else []
	if crews.is_empty():
		return
	var pending: Array = (losses.get(target, []) as Array).filter(func(x: Actor) -> bool: return not arrows.has(x.id)) if target >= 0 else []
	for q in crews.size():
		var a: Actor = crews[q]
		var t0 := i + 0.08 + 0.22 * data.rnd(a.id, 63, i)
		var t1 := t0 + 0.52
		var p0 := at(a, t0)
		var p1: Vector2
		var h1 := 0.0
		if target >= 0:
			if _live[target].is_empty():
				continue
			var aim: Actor = pending[q] if q < pending.size() else _live[target][int(data.rnd(a.id, 64, i) * _live[target].size())]
			p1 = at(aim, t1)
			h1 = height(aim, t1)
			for v: Actor in pending:
				if not arrows.has(v.id) and at(v, t1).distance_to(p1) < 60.0:
					arrows[v.id] = t1 + 0.02
		else:
			p1 = _structure_point(to, a.id)
			h1 = lerpf(8.0, map.wall_height, data.rnd(a.id, 65, i)) if to != "castle" else lerpf(20.0, 80.0, data.rnd(a.id, 65, i))
		var kind := "fireball" if a.unit == "dragon" else "stone_shot"
		_shot(kind, t0, t1, p0, 30.0, p1, h1, 120.0)
		a.attacks.append(t0)
		sound("catapult", t0)
		_impact(t1, p1, h1, target < 0)

func _impact(t: float, p: Vector2, h: float, stone: bool) -> void:
	add_fx("impact", t, p, h, 1.6)
	add_fx("rock" if stone else "dirt", t, p, h, 1.2)
	add_fx("dust", t + 0.02, p, h, 1.6)
	shake(t, 4.0)
	sound("wall_hit" if stone else "explosion", t)
	if stone and p.y < map.CORNER_Y and absf(p.x - map.wall_x(p.y)) < 8.0:
		segment_events.append({"t": t, "y": p.y})
	else:
		add_lasting("scorch", t, p)

func _trap(i: int, act: Dictionary, losses: Dictionary, arrows: Dictionary) -> void:
	var g := _gi(act.get("to"))
	if g < 0:
		g = _gi(act.get("from"))
	if g < 0 or _live[g].is_empty():
		return
	for v: Actor in losses.get(g, []):
		if not arrows.has(v.id):
			var t := i + 0.35 + 0.2 * data.rnd(v.id, 66)
			arrows[v.id] = t
			add_fx("dirt", t, at(v, t), 0.0, 1.0)
			add_lasting("spikes", t, at(v, t))
	var c := at(_live[g][0], i + 0.4)
	add_fx("dust", i + 0.4, c, 0.0, 1.6)
	sound("sword", i + 0.4)

func _burn(i: int, act: Dictionary) -> void:
	var to := str(act.get("to", ""))
	var g := _gi(to)
	var t := i + 0.45
	var p := Vector2.ZERO
	if g >= 0 and not _live[g].is_empty():
		p = at(_live[g][int(data.rnd(g, 67, i) * _live[g].size())], t)
	elif to in ["castle", "gate", "wall", "tower"]:
		p = _structure_point(to, i)
	elif map.fort:
		p = Vector2(map.wall_mid + 150.0 + data.rnd(i, 68) * 380.0, 322.0 + data.rnd(i, 69) * 16.0)
	else:
		return
	add_fx("explosion", t, p, 4.0, 0.9)
	add_lasting("fire", t, p, 0.0, 1.0, INF if g < 0 else t + 5.0)
	add_lasting("smoke", t + 0.3, p, 16.0, 1.0, INF if g < 0 else t + 6.0)
	sound("explosion", t)

func _charge(i: int, act: Dictionary) -> void:
	var g := _gi(act.get("from"))
	if g < 0:
		return
	sound("horse", i + 0.05)
	sound("shield", i + 0.6)
	for a: Actor in _sample(_live[g], 10, g):
		for q in 3:
			var t := i + 0.1 + q * 0.27
			if at(a, t).distance_to(at(a, t + 0.2)) > 14.0:
				add_fx("dust", t, at(a, t), 0.0, 1.0)
	shake(i + 0.55, 2.0)

func _blows(i: int) -> void:
	var clangs := 0
	for a in actors:
		if a.die < INF or a.group < 0:
			continue
		if a.mode == Mode.FIGHT and a.foe >= 0 and a.lane_slot < (3 if not CROWD.has(actors[a.foe].unit) else 9):
			var foe := actors[a.foe]
			if foe.die < INF:
				continue
			while a.next_attack < i + 1.0:
				var t := maxf(a.next_attack, float(i))
				a.next_attack = t + lerpf(0.62, 1.05, data.rnd(a.id, 70, int(t * 8.0)))
				if t < i or at(a, t).distance_to(at(foe, t)) > 58.0 or absf(height(a, t) - height(foe, t)) > 8.0:
					continue
				a.attacks.append(t)
				var hit := t + 0.05
				if data.rnd(a.id, 71, i) < 0.55:
					foe.hits.append(hit)
					add_fx("spark", hit, (at(a, t) + at(foe, t)) * 0.5, height(a, t) + 14.0, 1.0)
				if clangs % 6 == 0:
					sound("sword" if data.rnd(a.id, 72, i) < 0.7 else "shield", hit)
				clangs += 1
		elif a.cat == "cavalry" or a.mode == Mode.FLEE or (a.cat == "siege" and a.id % 2 == 0) or a.id % 4 == 0:
			var t := i + data.rnd(a.id, 73, i) * 0.8
			if at(a, t).distance_to(at(a, t + 0.2)) > 7.0 and height(a, t) < 1.0:
				add_fx("dust", t, at(a, t), 0.0, 0.8 if a.cat != "cavalry" else 1.1)
	if _stage == "march":
		sound("step", i + 0.1)
		sound("march", i + 0.55)
		if i % 2 == 0:
			sound("drum", i + 0.3)

# --- estruturas ---------------------------------------------------------------------------------

func _structures(i: int) -> void:
	for a: Dictionary in _acts:
		var g := _gi(a.get("from"))
		match str(a.k):
			"ram":
				if g < 0 or _live[g].is_empty():
					continue
				var r: Actor = _live[g][0]
				for q in 2:
					var t := i + 0.22 + q * 0.45
					r.attacks.append(t - 0.12)
					var p := Vector2(map.wall_x(map.GATE_Y) - 4.0, map.GATE_Y + 2.0)
					if at(r, t).distance_to(p) < 70.0:
						add_fx("wood", t, p, 14.0, 0.7)
						add_fx("dust", t, p, 4.0, 0.8)
						shake(t, 2.2)
						sound("wall_hit", t)
						gate_events.append({"t": t})
			"gate_broken":
				pass
			"castle_hit":
				for q in 3:
					var t := i + 0.2 + q * 0.27
					var p := map.castle + Vector2((data.rnd(i, 80 + q) - 0.5) * 76.0, 2.0)
					var h := lerpf(16.0, 84.0, data.rnd(i, 84 + q))
					if g < 0 or data.groups[g].category != "siege":
						var thrower := _nearest_to_castle(q)
						if thrower != null:
							_shot("fireball", t - 0.3, t, at(thrower, t - 0.3), 16.0, p, h, 34.0)
							thrower.attacks.append(t - 0.3)
					add_fx("explosion", t, p, h, 1.0)
					add_fx("rock", t, p, h, 1.0)
					if q == 0:
						add_lasting("fire", t, p, h, 1.0)
						lasting[-1]["castle"] = true
						add_lasting("smoke", t, p, h + 14.0, 1.3)
						lasting[-1]["castle"] = true
					castle_events.append({"t": t})
					shake(t, 3.5)
					sound("explosion", t)
	if gate_broken_at >= i and gate_broken_at < i + 1:
		var p := Vector2(map.wall_x(map.GATE_Y), map.GATE_Y)
		for q in 5:
			add_fx("wood", gate_broken_at + q * 0.02, p + Vector2(q * 6.0 - 12.0, q * 3.0 - 6.0), 18.0, 1.4)
			add_fx("dust", gate_broken_at + 0.03 * q, p + Vector2(q * 8.0 - 16.0, q * 4.0 - 8.0), 2.0, 1.8)
		shake(gate_broken_at, 7.0)
		flashes.append(Vector2(gate_broken_at, 0.18))
		sound("gate_break", gate_broken_at)
		sound("crowd_cheer", gate_broken_at + 0.2)
		moments.append({"t": gate_broken_at, "text": "O portão cedeu!", "side": "a", "slow": 0.55})
	if breach_at >= i and breach_at < i + 1:
		var c := Vector2(map.wall_x(map.BREACH_Y), map.BREACH_Y)
		for q in 9:
			var off := Vector2((q - 4) * 8.0, (q - 4) * 4.0)
			add_fx("rock", breach_at + 0.02 * q, c + off, 10.0 + q * 3.0, 1.6)
			add_fx("dust", breach_at + 0.05 * q, c + off, 4.0 + (q % 3) * 12.0, 2.6)
		add_fx("explosion", breach_at, c, 20.0, 1.6)
		add_lasting("smoke", breach_at + 0.4, c + Vector2(14, -4), 12.0, 1.4)
		add_lasting("fire", breach_at + 0.5, c + Vector2(26, -16), 0.0, 0.8)
		shake(breach_at, 11.0)
		flashes.append(Vector2(breach_at, 0.3))
		sound("explosion", breach_at)
		sound("gate_break", breach_at + 0.1)
		sound("crowd_panic", breach_at + 0.4)
		moments.append({"t": breach_at, "text": "A muralha desabou!", "side": "a", "slow": 0.45})
	if castle_falls_at >= i and castle_falls_at < i + 1:
		for q in 12:
			var off := Vector2((data.rnd(q, 90) - 0.5) * 100.0, 4.0)
			add_fx("explosion", castle_falls_at + q * 0.05, map.castle + off, data.rnd(q, 91) * 80.0, 1.4)
			add_fx("rock", castle_falls_at + q * 0.05, map.castle + off, 30.0 + data.rnd(q, 91) * 60.0, 1.8)
			add_fx("dust", castle_falls_at + q * 0.06, map.castle + off, data.rnd(q, 92) * 30.0, 3.0)
		shake(castle_falls_at, 13.0)
		shake(castle_falls_at + 0.35, 9.0)
		flashes.append(Vector2(castle_falls_at, 0.4))
		sound("explosion", castle_falls_at)
		sound("gate_break", castle_falls_at + 0.2)
		sound("crowd_panic", castle_falls_at + 0.3)
		moments.append({"t": castle_falls_at, "text": "O castelo caiu!", "side": "a", "slow": 0.4})

func _nearest_to_castle(rank: int) -> Actor:
	var list: Array[Actor] = []
	for a in actors:
		if a.side == 0 and a.group >= 0 and a.die == INF and a.cat != "siege":
			list.append(a)
	list.sort_custom(func(x: Actor, y: Actor) -> bool: return x.pos.distance_squared_to(map.castle) < y.pos.distance_squared_to(map.castle))
	return list[mini(rank * 2, list.size() - 1)] if not list.is_empty() else null

func _special(i: int) -> void:
	for a: Dictionary in _acts:
		var ref := str(a.get("to", a.get("from", "")))
		var side := ref.left(1)
		match str(a.k):
			"general_wounded", "general_killed":
				if not generals.has(side):
					side = str(a.get("from", "")).left(1)
				if not generals.has(side):
					continue
				var who: Actor = generals[side]
				var dead: bool = str(a.k) == "general_killed"
				var t := i + 0.5
				who.hits.append(t)
				add_fx("impact", t, at(who, t), 16.0, 1.6)
				add_fx("blood", t, at(who, t), 18.0, 1.4)
				if dead and who.die == INF:
					who.die = t
					who.die_vec = Vector2(-10.0 if who.side == 0 else 10.0, 3.0)
				sound("horn", t)
				var who_name := str(data.general(side).get("name", "O general"))
				moments.append({"t": t, "text": "%s %s!" % [who_name, "tombou em combate" if dead else "sofreu um ferimento"], "side": "d" if side == "a" else "a", "slow": 0.25, "who": side})
			"morale_break", "rout":
				sound("crowd_panic", i + 0.2)
				var g := _gi(a.get("from"))
				if g >= 0:
					for x: Actor in _live[g]:
						if x.die == INF and data.rnd(x.id, 95) < 0.6:
							add_lasting("weapon", i + data.rnd(x.id, 96) * 0.7, at(x, i + 0.3) + Vector2(6, 2))
				if str(a.k) == "morale_break" and side in ["a", "d"]:
					moments.append({"t": i + 0.2, "text": "A coragem %s se quebra!" % ("dos atacantes" if side == "a" else "dos defensores"), "side": "d" if side == "a" else "a", "slow": 0.6})
			"rally":
				sound("horn", i + 0.2)
				moments.append({"t": i + 0.2, "text": "As tropas se reagrupam!", "side": side, "slow": 0.8})
			"surrender":
				moments.append({"t": i + 0.2, "text": "Rendição!", "side": "d" if side == "a" else "a", "slow": 0.7})
			"reserve_joins":
				sound("horn", i + 0.1)
				moments.append({"t": i + 0.1, "text": "A reserva entra na luta!", "side": side, "slow": 1.0})
			"enter":
				sound("crowd_cheer", i + 0.2)
	if i == data.n - 1 or (i == data.n and capture_at == INF):
		if capture_at == INF:
			capture_at = i + 0.8
			sound("horn", capture_at)
			sound("crowd_cheer", capture_at + 0.3)

# --- camera -------------------------------------------------------------------------------------

func _center_of(side: int, fighting := false) -> Vector2:
	var sum := Vector2.ZERO
	var c := 0
	for a in actors:
		if a.side == side and a.die == INF and a.group >= 0 and (not fighting or a.mode == Mode.FIGHT) and a.pos.x > 0.0 and a.pos.x < map.width:
			sum += a.pos
			c += 1
	return sum / c if c > 0 else Vector2(map.center, map.MID)

## (x, y, zoom) para cada fronteira de tique
func _focus(i: int) -> void:
	front.append(_center_of(0))
	var a := _center_of(0)
	var d := _center_of(1)
	var f := Vector3(map.center, 0.0, 1.0)
	match _stage:
		"march":
			var p := (i + PRE + 1.0) / float(PRE + _march_len())
			f = Vector3(a.x + 70.0, 0, 1.0) if p < 0.62 else Vector3(d.x - 90.0, 0, 1.0)
			if p >= 0.99:
				f = Vector3((a.x + d.x) * 0.5, 0, 0.85)
		"recon": f = Vector3(map.center - (0.0 if not map.fort else 40.0), 0, 0.85)
		"clash": f = Vector3(map.center + _mid_shift, 0, 1.15 if not map.fort else 1.0)
		"siege": f = Vector3(map.wall_mid - 120.0, 0, 1.0)
		"invasion": f = Vector3(map.wall_mid + 60.0, 0, 1.15)
		"inner": f = Vector3(map.wall_mid + 290.0, 0, 1.15)
		"keep": f = Vector3(map.castle.x - 90.0, 0, 1.15)
		_:
			var w := _center_of(0 if data.winner() == "a" else 1)
			f = Vector3(w.x, 0, 1.0)
			if map.fort and data.winner() == "a":
				f.x = map.castle.x - 60.0
	if breach_at >= i and breach_at < i + 1.4:
		f = Vector3(map.wall_x(map.BREACH_Y) - 20.0, 0, 1.3)
	elif gate_broken_at >= i and gate_broken_at < i + 1.0:
		f = Vector3(map.wall_x(map.GATE_Y) - 30.0, 0, 1.25)
	focus.append(f)
