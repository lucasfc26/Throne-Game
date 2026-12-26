extends Control
## Linha do tempo clicavel: etapas, acontecimentos e posicao atual.
signal seek_to(time: float)
const Data := preload("res://scripts/battle/battle_data.gd")
const STAGE_COLOR := {"march": "#4B5B73", "recon": "#4F6F7E", "clash": "#8A4A3C", "siege": "#8C6A35", "invasion": "#A3503A", "inner": "#94414A", "keep": "#7B4B86", "result": "#4E7A5C"}
const EVENT := {"gate_broken": ["door", "O portão cedeu"], "wall_broken": ["warning", "A muralha desabou"], "castle_falls": ["crown", "O castelo caiu"], "general_wounded": ["wound", "General ferido"], "general_killed": ["skull", "General morto"], "rout": ["speed", "Debandada"], "rally": ["flag", "Tropas reagrupadas"], "climb": ["arrow_up", "Escalada das muralhas"], "reserve_joins": ["army", "A reserva entra na luta"], "trap": ["warning", "Armadilhas"], "surrender": ["peace", "Rendição"]}
var data: Data
var t := 0.0
var from := -1.0
var to := 1.0
var _events: Array[Dictionary] = []
var _drag := false

func setup(d: Data, start: float, end: float) -> void:
	data = d
	from = start
	to = end
	custom_minimum_size = Vector2(200, 26)
	mouse_filter = Control.MOUSE_FILTER_STOP
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	var seen := {}
	for i in data.n:
		for a: Dictionary in data.actions[i]:
			var k := str(a.k)
			if not EVENT.has(k) or (k in ["climb", "trap"] and seen.has(k)):
				continue
			seen[k] = true
			if _events.any(func(e: Dictionary) -> bool: return e.k == k and int(e.t) == i):
				continue
			_events.append({"t": i + 0.4, "k": k, "icon": EVENT[k][0], "text": EVENT[k][1]})

func _x(time: float) -> float:
	return clampf((time - from) / (to - from), 0.0, 1.0) * size.x

func show_time(time: float) -> void:
	t = time
	queue_redraw()

func _draw() -> void:
	var font: Font = UI.fonts.body
	var fs: int = UI.sizes.body
	draw_rect(Rect2(0, 14, size.x, 11), Color("#0B0F18"))
	for c: Dictionary in data.chapters:
		var x0 := _x(float(c.from)) if int(c.from) > 0 else 0.0
		var x1 := _x(float(c.to)) if int(c.to) < data.n else size.x
		var base := Color(STAGE_COLOR.get(c.stage, "#4B5B73"))
		draw_rect(Rect2(x0 + 1, 15, x1 - x0 - 1, 9), base.darkened(0.45))
		var done := clampf(_x(t) - x0, 0.0, x1 - x0 - 1)
		draw_rect(Rect2(x0 + 1, 15, done, 9), base.lightened(0.08))
		draw_rect(Rect2(x0 + 1, 15, done, 2), base.lightened(0.35))
		var title := str(Data.STAGE_NAMES.get(c.stage, ""))
		if font.get_string_size(title, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x < x1 - x0 - 6:
			var now := t >= float(c.from) and t < float(c.to) or (t < 0 and int(c.from) == 0) or (t >= data.n and int(c.to) == data.n)
			draw_string(font, Vector2(x0 + 3, 10), title, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color("#F2D48C") if now else Color("#AAB3C0"))
	for e in _events:
		var x := roundf(_x(e.t))
		draw_rect(Rect2(x - 1, 13, 2, 13), Color("#F2D48C"))
		draw_texture_rect(Art.icon(e.icon), Rect2(x - 7, 12, 14, 14), false)
	var p := roundf(_x(t))
	draw_rect(Rect2(p - 1, 11, 3, 15), Color("#0B0F18"))
	draw_rect(Rect2(p, 11, 1, 15), Color("#FFF4D0"))
	draw_colored_polygon(PackedVector2Array([Vector2(p - 4, 8), Vector2(p + 5, 8), Vector2(p + 0.5, 13)]), Color("#F2D48C"))

func _get_tooltip(at: Vector2) -> String:
	for e in _events:
		if absf(_x(e.t) - at.x) < 8.0:
			return e.text
	var time := lerpf(from, to, at.x / size.x)
	return str(Data.STAGE_NAMES.get(data.stage_at(time), ""))

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and (event as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		_drag = event.pressed
		if _drag:
			_go((event as InputEventMouseButton).position.x)
		accept_event()
	elif event is InputEventMouseMotion and _drag:
		_go((event as InputEventMouseMotion).position.x)
		accept_event()

func _go(x: float) -> void:
	for e in _events:
		if absf(_x(e.t) - x) < 7.0:
			seek_to.emit(e.t - 0.3)
			return
	seek_to.emit(lerpf(from, to, clampf(x / size.x, 0.0, 1.0)))
