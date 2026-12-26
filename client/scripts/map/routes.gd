extends Node2D
## Setas tracejadas das marchas planejadas, com tracos correndo no sentido do movimento.
var highlight := false
var _routes: Array = []
var _t := 0.0

func set_routes(list: Array) -> void:
	_routes = list
	set_process(not list.is_empty())
	queue_redraw()

func _process(delta: float) -> void:
	var before := int(_t * 12.0)
	_t += delta
	if int(_t * 12.0) != before:
		queue_redraw()

func _draw() -> void:
	for r in _routes:
		var pts: PackedVector2Array = _smooth(r.points)
		if pts.size() < 2:
			continue
		var color: Color = r.color
		var width := 4.0 if highlight else 3.0
		_dashes(pts, Color("#1A1420", 0.8), width + 2.0, 1.0)
		_dashes(pts, color.lightened(0.25), width, 0.0)
		var tip := pts[-1]
		var d := (tip - pts[maxi(0, pts.size() - 4)]).normalized()
		var n := Vector2(-d.y, d.x)
		for e in [[2.0, Color("#1A1420")], [0.0, Color("#E05A3E") if r.attack else color.lightened(0.35)]]:
			var g: float = e[0]
			draw_colored_polygon(PackedVector2Array([tip + d * (8 + g * 1.5), tip - d * (4 + g) + n * (7 + g * 1.3), tip - d * (4 + g) - n * (7 + g * 1.3)]), e[1])

func _smooth(raw: PackedVector2Array) -> PackedVector2Array:
	if raw.size() < 3:
		return raw
	var out := PackedVector2Array([raw[0]])
	for i in range(1, raw.size() - 1):
		out.append((raw[i - 1] + raw[i] * 2.0 + raw[i + 1]) / 4.0)
	# termina antes do castelo de destino
	out.append(raw[-1] if raw.size() < 4 else raw[-2])
	return out

func _dashes(pts: PackedVector2Array, color: Color, width: float, grow: float) -> void:
	var dash := 8.0
	var gap := 5.0
	var period := dash + gap
	var phase := fmod(_t * 14.0, period) - period
	var s := 0.0
	for i in range(1, pts.size()):
		var a := pts[i - 1]
		var b := pts[i]
		var length := a.distance_to(b)
		if length < 0.01:
			continue
		var u := (b - a) / length
		var from := phase + ceilf((s - phase - dash) / period) * period
		while from < s + length:
			var x := maxf(from - grow, s)
			var y := minf(from + dash + grow, s + length)
			if y > x:
				draw_line(a + u * (x - s), a + u * (y - s), color, width)
			from += period
		s += length
