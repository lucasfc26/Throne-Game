extends RefCounted
## Geometria do campo de batalha. A muralha oeste corre na diagonal (2 px em x para cada 1 px em y) e a sul, na horizontal.
const HORIZON := 262.0
const TOP := 302.0
const BOTTOM := 470.0
const MID := 386.0
const SLOPE := 2.0
const FAR_Y := 292.0
const CORNER_Y := 484.0
const GATE_Y := 412.0
const BREACH_Y := 346.0
const SHOT := Vector2(8, -5)

var width := 1560.0
var center := 780.0
var fort := false
var walls := false
var dungeon := false
## x da muralha em y = MID
var wall_mid := 1130.0
var wall_height := 40.0
var castle := Vector2(1700, 352)
var towers: Array[Vector2] = []
var ladders: PackedFloat32Array = [316.0, 372.0, 383.0, 441.0, 453.0, 327.0]
var siege_spots: PackedFloat32Array = [322.0, 446.0, 377.0]
var moat := 0.0
## Distancia segura da muralha para quem espera do lado de fora
var bank := 26.0

func _init(data: RefCounted) -> void:
	fort = data.has_fort
	walls = data.has_walls
	dungeon = data.dungeon
	if not fort:
		return
	width = 2060.0
	center = wall_mid - 262.0
	if not walls:
		center = wall_mid - 60.0
		return
	var walk: Array = Art.manifest.get("fort", {}).get("wall", {}).get("walk_y", [])
	var level := clampi(int(data.fort.get("wallLevel", 1)), 1, 4)
	wall_height = 48.0 - float(walk[level - 1]) if walk.size() >= level else 34.0
	moat = 0.0 if int(data.fort.get("moat", 0)) <= 0 else 26.0
	bank = 26.0 if moat <= 0.0 else 74.0
	var count := clampi(int(data.fort.get("towers", 2)), 0, 12)
	# Cantos sempre existem; as torres contadas ocupam a muralha a partir do portao.
	var spots := [GATE_Y - 19.0, GATE_Y + 19.0, 312.0, 456.0, 374.0]
	for i in mini(count, spots.size()):
		towers.append(Vector2(wall_x(spots[i]), spots[i]))

func wall_x(y: float) -> float:
	return wall_mid + (y - MID) * SLOPE

func inside(p: Vector2) -> bool:
	return walls and p.x > wall_x(p.y)

func corner() -> Vector2:
	return Vector2(wall_x(CORNER_Y), CORNER_Y)

## Passagem na muralha: [fora, dentro]
func passage(y: float) -> Array[Vector2]:
	return [Vector2(wall_x(y) - 40, y + 9), Vector2(wall_x(y) + 58, y - 14)]

## Ponto do adarve; row 0 = ameias, 1 e 2 = atras
func walkway(y: float, row := 0) -> Vector2:
	return Vector2(wall_x(y) + 5 + row * 9, y - 2 - row * 4)

func on_solid_wall(y: float, breached: bool) -> bool:
	return absf(y - GATE_Y) > 13.0 and not (breached and absf(y - BREACH_Y) < 17.0)
