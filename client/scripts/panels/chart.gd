extends Control
## Grafico de linhas do historico, desenhado como nanquim sobre pergaminho.
const INK := Color("#3A2620")
var series: Array = []          # [{name, color, values: [float]}]
var rounds: Array = []
var _hover := -1

func _init() -> void:
	custom_minimum_size = Vector2(240, 104)
	size_flags_horizontal = SIZE_EXPAND_FILL
	mouse_filter = MOUSE_FILTER_PASS
	mouse_exited.connect(func() -> void:
		_hover = -1
		queue_redraw())

func _plot() -> Rect2:
	return Rect2(6, 6, size.x - 12, size.y - 22)

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and rounds.size() > 1:
		var r := _plot()
		var i := clampi(roundi((event.position.x - r.position.x) / r.size.x * (rounds.size() - 1)), 0, rounds.size() - 1)
		if i != _hover:
			_hover = i
			var lines: Array[String] = ["Rodada %d" % int(rounds[i])]
			for s in series:
				lines.append("%s: %d" % [s.name, roundi(s.values[i])])
			tooltip_text = "\n".join(lines)
			queue_redraw()

func _draw() -> void:
	var r := _plot()
	for i in 4:
		var y := roundf(r.position.y + r.size.y * i / 3.0)
		var x := r.position.x
		while x < r.end.x:
			draw_rect(Rect2(x, y, 3, 1), Color(INK, 0.22))
			x += 6.0
	draw_rect(Rect2(r.position.x, r.end.y, r.size.x, 1), INK)
	draw_rect(Rect2(r.position.x, r.position.y, 1, r.size.y), INK)
	var font: Font = UI.fonts.body
	var fs: int = UI.sizes.body
	if rounds.size() < 2:
		draw_string(font, r.position + Vector2(8, r.size.y * 0.5), "O escriba começa a anotar na próxima rodada.", HORIZONTAL_ALIGNMENT_LEFT, r.size.x - 12, fs, INK)
		return
	if _hover >= 0:
		draw_rect(Rect2(r.position.x + r.size.x * _hover / (rounds.size() - 1), r.position.y, 1, r.size.y), Color(INK, 0.5))
	for s in series:
		var top := 1.0
		for v in s.values:
			top = maxf(top, float(v))
		var pts := PackedVector2Array()
		for i in s.values.size():
			pts.append(Vector2(r.position.x + r.size.x * i / (rounds.size() - 1), r.end.y - 2 - (r.size.y - 6) * float(s.values[i]) / top).round())
		for i in range(1, pts.size()):
			draw_line(pts[i - 1] + Vector2(0, 1), pts[i] + Vector2(0, 1), Color(INK, 0.35), 2.0)
			draw_line(pts[i - 1], pts[i], s.color, 2.0)
		for i in pts.size():
			if pts.size() <= 14 or i == pts.size() - 1 or i == _hover:
				draw_rect(Rect2(pts[i] - Vector2(2, 2), Vector2(4, 4)), INK)
				draw_rect(Rect2(pts[i] - Vector2(1, 1), Vector2(2, 2)), (s.color as Color).lightened(0.3))
	draw_string(font, Vector2(r.position.x, size.y - 3), "Rodada %d" % int(rounds[0]), HORIZONTAL_ALIGNMENT_LEFT, -1, fs, INK)
	draw_string(font, Vector2(r.position.x, size.y - 3), "Rodada %d" % int(rounds[-1]), HORIZONTAL_ALIGNMENT_RIGHT, r.size.x, fs, INK)
