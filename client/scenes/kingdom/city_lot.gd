extends Node2D
## Lote livre: terra batida, estacas e um sinal de mais.
func _draw() -> void:
	draw_rect(Rect2(-19, -13, 38, 16), Color("#4E382B", 0.55))
	draw_rect(Rect2(-17, -11, 34, 12), Color("#6E513A", 0.65))
	for x: int in [-19, 17]:
		for y: int in [-16, 0]:
			draw_rect(Rect2(x, y, 2, 5), Color("#8A6240"))
			draw_rect(Rect2(x, y + 5, 2, 1), Color("#1A1420", 0.5))
	for x in range(-15, 16, 6):
		draw_rect(Rect2(x, -14, 3, 1), Color("#E0CB9E", 0.7))
		draw_rect(Rect2(x, 2, 3, 1), Color("#E0CB9E", 0.7))
	draw_rect(Rect2(-1, -10, 3, 9), Color("#E3B24A"))
	draw_rect(Rect2(-4, -7, 9, 3), Color("#E3B24A"))
