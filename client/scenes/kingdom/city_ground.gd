extends Node2D
## Chao da cidade com os mesmos ladrilhos do mapa: bioma do territorio, ruas e caminho central.
const MapData := preload("res://scripts/map/map_data.gd")
var biome := 1
var width := 640
var top := 144
var bottom := 288
var streets: Array[int] = []       # linhas (em ladrilhos) com rua horizontal
var center := 320

func _draw() -> void:
	var tiles: Dictionary = Art.manifest.terrain
	if not tiles.has("terrain"):
		draw_rect(Rect2(0, top, width, bottom - top), Color("#4F7543"))
		return
	var ground: Texture2D = load(tiles.terrain.file)
	var road: Texture2D = load(tiles.road.file)
	var cx := center / 16
	for y in range(top / 16, bottom / 16):
		for x in width / 16:
			var h := MapData.hash2(x, y, 5)
			var v := h % 4 if h % 17 > 2 else 4 + h % 4
			draw_texture_rect_region(ground, Rect2(x * 16, y * 16, 16, 16), Rect2(v * 16, biome * 16, 16, 16))
	for y in range(top / 16, bottom / 16):
		for x in width / 16:
			var on_street := streets.has(y)
			var on_main := x == cx
			if not on_street and not on_main:
				continue
			var mask := 0
			if on_main and y > top / 16:
				mask |= 1
			if on_main:
				mask |= 4
			if on_street:
				mask |= (2 if x < width / 16 - 1 else 0) | 8
			draw_texture_rect_region(road, Rect2(x * 16, y * 16, 16, 16), Rect2(mask * 16, 0, 16, 16))
	# sombra suave no pe das muralhas de tras
	for i in 4:
		draw_rect(Rect2(0, top + i * 3, width, 3), Color(0.05, 0.07, 0.14, 0.30 - i * 0.07))
