extends Node2D
## Bandos de passaros cruzando o mapa de vez em quando.
var area := Vector2(1024, 768)
var _flocks: Array[Dictionary] = []
var _next := 3.0

func _process(delta: float) -> void:
	if not visible:
		return
	_next -= delta
	if _next <= 0.0 and _flocks.size() < 3:
		_next = randf_range(6.0, 14.0)
		var right := randf() < 0.5
		_flocks.append({"p": Vector2(-60.0 if right else area.x + 60.0, randf_range(0.1, 0.9) * area.y), "v": Vector2((1.0 if right else -1.0) * randf_range(26.0, 40.0), randf_range(-7.0, 7.0)), "n": randi_range(3, 7), "t": randf() * 5.0})
	for f in _flocks:
		f.p += f.v * delta
		f.t += delta
	_flocks = _flocks.filter(func(f: Dictionary) -> bool: return f.p.x > -90.0 and f.p.x < area.x + 90.0)
	queue_redraw()

func _draw() -> void:
	for f in _flocks:
		var back := -signf(f.v.x)
		for i in int(f.n):
			var row := (i + 1) / 2
			var p: Vector2 = (f.p + Vector2(back * row * 9.0, (row * 6.0) * (1 if i % 2 == 0 else -1)) + Vector2(0, sin(f.t * 2.0 + i) * 2.0)).round()
			var flap := int(f.t * 7.0 + i) % 4
			var wing: float = [-2.0, 0.0, 1.0, 0.0][flap]
			draw_rect(Rect2(p + Vector2(8, 22), Vector2(4, 1)), Color(0.04, 0.06, 0.1, 0.22))
			draw_rect(Rect2(p, Vector2(2, 1)), Color("#2A2430"))
			draw_rect(Rect2(p + Vector2(-2, wing), Vector2(2, 1)), Color("#3E3844"))
			draw_rect(Rect2(p + Vector2(2, wing), Vector2(2, 1)), Color("#3E3844"))
			draw_rect(Rect2(p + Vector2(-back, 0), Vector2(1, 1)), Color("#E8DCC0"))
