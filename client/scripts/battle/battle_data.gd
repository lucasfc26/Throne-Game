extends RefCounted
## Leitura tipada de um BattleRecord (shared/src/battle.ts). So normaliza e indexa: nenhum resultado e calculado aqui.
## Fronteira b = estado apos o quadro b-1; b = 0 e o inicio. A posicao de reproducao T e medida em quadros.
const SCALES := [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 2000, 5000]
const MAX_SPRITES := 150
const MONSTERS := ["goblin", "skeleton", "orc", "troll", "dragon"]
const CATEGORY := {
	"militia": "melee", "infantry": "melee", "spearman": "spear", "archer": "ranged", "crossbowman": "ranged",
	"light_cavalry": "cavalry", "heavy_cavalry": "cavalry", "knight": "cavalry", "mercenary": "melee",
	"ram": "siege", "catapult": "siege", "trebuchet": "siege", "siege_tower": "siege", "adventurer": "melee", "bandit": "melee",
	"goblin": "melee", "skeleton": "melee", "orc": "melee", "troll": "melee", "dragon": "melee",
}
const STAGE_NAMES := {
	"march": "A marcha", "recon": "Reconhecimento", "clash": "O choque", "siege": "O cerco", "invasion": "A invasão",
	"inner": "Combate nas ruas", "keep": "O castelo", "result": "O desfecho",
}

var rec: Dictionary
var fort: Dictionary
var has_fort := false
var has_walls := false
var dungeon := false
var seed_value := 0
var groups: Array[Dictionary] = []
var index := {}
var n := 0
var stages: PackedStringArray = []
var actions: Array = []
## Homens por fronteira: men[b][g]
var men: Array[PackedInt32Array] = []
var wall: PackedFloat32Array = []
var gate: PackedFloat32Array = []
var castle: PackedFloat32Array = []
var morale := {"a": PackedFloat32Array(), "d": PackedFloat32Array()}
var scale := 1
## Trechos continuos de uma mesma etapa: {stage, from, to}
var chapters: Array[Dictionary] = []
var start_men := {"a": 0, "d": 0}

func _init(record: Dictionary) -> void:
	rec = record
	seed_value = int(rec.get("seed", 1))
	dungeon = str(rec.get("kind", "")) == "dungeon"
	has_fort = rec.get("fort") is Dictionary
	fort = rec.fort if has_fort else {}
	has_walls = has_fort and int(fort.get("wallLevel", 0)) > 0
	for g: Dictionary in rec.get("groups", []):
		index[str(g.id)] = groups.size()
		groups.append({
			"id": str(g.id), "side": str(g.side), "unit": str(g.unit), "post": str(g.get("post", "field")), "count": int(g.count),
			"kingdom": g.get("kingdomId"), "color": g.get("color"), "category": str(CATEGORY.get(str(g.unit), "melee")),
		})
	_read_frames(rec.get("frames", []))
	_pick_scale()
	for g in groups.size():
		start_men[groups[g].side] += men[0][g]

func _read_frames(frames: Array) -> void:
	n = frames.size()
	var first := PackedInt32Array()
	for g in groups:
		first.append(int(g.count))
	men.append(first)
	# o primeiro quadro (marcha) ainda nao tem dano: ele define o estado inicial das estruturas
	var opening: Dictionary = frames[0] if n > 0 else {}
	wall.append(float(opening.get("wall", 0)))
	gate.append(float(opening.get("gate", 0)))
	castle.append(float(opening.get("castle", 0)))
	for side in ["a", "d"]:
		morale[side].append(float(opening.get("morale", {}).get(side, 100)))
	for f: Dictionary in frames:
		var row := PackedInt32Array()
		var counts: Dictionary = f.get("counts", {})
		for g in groups.size():
			row.append(maxi(0, int(counts.get(groups[g].id, 0))))
		men.append(row)
		wall.append(float(f.get("wall", 0)))
		gate.append(float(f.get("gate", 0)))
		castle.append(float(f.get("castle", 0)))
		for side in ["a", "d"]:
			morale[side].append(clampf(float(f.get("morale", {}).get(side, 100)), 0.0, 100.0))
		stages.append(str(f.get("stage", "clash")))
		actions.append(f.get("actions", []))
		if chapters.is_empty() or chapters[-1].stage != stages[-1]:
			chapters.append({"stage": stages[-1], "from": stages.size() - 1, "to": stages.size()})
		chapters[-1].to = stages.size()

func _pick_scale() -> void:
	for s: int in SCALES:
		scale = s
		var worst := 0
		for b in men.size():
			var total := 0
			for g in groups.size():
				total += sprites(g, b)
			worst = maxi(worst, total)
		if worst <= MAX_SPRITES:
			return

## Bonecos vivos do grupo na fronteira b: homens / escala, para cima; zero somente quando nao ha homens.
func sprites(g: int, b: int) -> int:
	return ceili(men[b][g] / float(scale))

func max_sprites(g: int) -> int:
	var m := 0
	for b in men.size():
		m = maxi(m, sprites(g, b))
	return m

func men_at(g: int, t: float) -> int:
	var b := clampi(floori(t), 0, n)
	if b >= n:
		return men[n][g]
	return roundi(lerpf(men[b][g], men[b + 1][g], t - b))

func side_men(side: String, t: float) -> int:
	var total := 0
	for g in groups.size():
		if groups[g].side == side:
			total += men_at(g, t)
	return total

func series(values: PackedFloat32Array, t: float) -> float:
	var b := clampi(floori(t), 0, n)
	return values[n] if b >= n else lerpf(values[b], values[b + 1], t - b)

func stage_at(t: float) -> String:
	return "march" if n == 0 else stages[clampi(floori(t), 0, n - 1)]

func side(id: String) -> Dictionary:
	return rec.get("sides", {}).get(id, {})

func general(id: String) -> Dictionary:
	var g: Variant = side(id).get("general")
	return g if g is Dictionary else {}

func leader(id: String) -> Dictionary:
	var list: Array = side(id).get("kingdoms", [])
	return list[0] if not list.is_empty() else {"id": null, "name": "Desconhecidos", "color": null}

func color(id: Variant) -> Color:
	return Game.color_of(id)

func side_color(id: String) -> Color:
	return color(leader(id).get("color"))

func unit_name(unit: String, plural := true) -> String:
	var info: Dictionary = Game.info("units", unit)
	return str(info.get("plural" if plural else "name", info.get("name", unit)))

func result() -> Dictionary:
	return rec.get("result", {})

func winner() -> String:
	return str(result().get("winner", "d"))

## Ruido deterministico em [0, 1), estavel por semente da batalha.
func rnd(a: int, b := 0, c := 0) -> float:
	return (hash(Vector4i(seed_value & 0x7fffffff, a, b, c)) & 0xffffff) / 16777216.0
