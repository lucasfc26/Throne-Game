extends Control
## Barra de batalha: preenche a partir da borda do proprio lado, com rastro do que se perdeu ha pouco.
var color := Color.WHITE
var mirrored := false
var ratio := 1.0
var ghost := 1.0
var ticks := 0

func _init(tint: Color, box: Vector2, from_right := false, marks := 0) -> void:
	color = tint
	mirrored = from_right
	ticks = marks
	custom_minimum_size = box
	mouse_filter = Control.MOUSE_FILTER_PASS

func show_value(value: float, trail := -1.0) -> void:
	value = clampf(value, 0.0, 1.0)
	trail = value if trail < 0.0 else clampf(trail, value, 1.0)
	if absf(value - ratio) > 0.0005 or absf(trail - ghost) > 0.0005:
		ratio = value
		ghost = trail
		queue_redraw()

func _part(k: float) -> Rect2:
	var w := roundf((size.x - 2.0) * k)
	return Rect2(size.x - 1.0 - w if mirrored else 1.0, 1.0, w, size.y - 2.0)

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color("#0B0F18"))
	draw_rect(Rect2(1, 1, size.x - 2, size.y - 2), Color("#222B3B"))
	draw_rect(_part(ghost), Color("#F0D9A0"))
	var r := _part(ratio)
	draw_rect(r, color)
	draw_rect(Rect2(r.position, Vector2(r.size.x, maxf(1.0, floorf(r.size.y * 0.3)))), color.lightened(0.32))
	draw_rect(Rect2(r.position.x, r.end.y - 1.0, r.size.x, 1.0), color.darkened(0.35))
	for i in range(1, ticks):
		draw_rect(Rect2(roundf(size.x * i / ticks), 1, 1, size.y - 2), Color(0.04, 0.06, 0.09, 0.55))
