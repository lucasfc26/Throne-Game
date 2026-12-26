extends Control
## Cenario animado do menu: camadas de Art.manifest.backgrounds.menu com deriva e paralaxe do mouse,
## estrelas, tochas, bandeira e brasas. Sem os arquivos, desenha uma noite estilizada por codigo.
const LAYER_SHADER := preload("res://scripts/ui/menu_layer.gdshader")
## Pontos animados sobre a arte de tools/art/world/backgrounds.mjs (menu), em texels da camada:
## [x, y, comprimento, altura] do pano de cada bandeira do castelo e do estandarte em primeiro plano.
const CASTLE := Vector2(472, 0)
const CASTLE_FLAGS := [[188, 2, 16, 9], [142, 14, 11, 6], [236, 22, 11, 6], [104, 28, 11, 6], [272, 36, 11, 6], [64, 76, 11, 6], [312, 70, 11, 6], [38, 162, 11, 6], [338, 162, 11, 6]]
const FRONT_FLAG := Vector4(239, 18, 29, 30)
## Tochas na camada do castelo: [x, y, tem chama]
const TORCHES := [[560, 262, true], [760, 262, true], [592, 202, true], [730, 202, true], [660, 294, false], [660, 142, false]]
## 0 = nitido; >0 escurece para telas com paineis por cima.
@export var dim := 0.0

class Layer extends Control:
	var texture: Texture2D
	## fator de paralaxe do manifesto (0 = parado, 1 = primeiro plano)
	var speed := 0.0
	var top := 0.0
	## deriva propria em px/s (nuvens)
	var drift_speed := 0.0
	var drift := 0.0
	var shift := Vector2.ZERO
	func _draw() -> void:
		if texture == null:
			return
		var w := float(texture.get_width())
		var x := fposmod(drift + shift.x, w) - w
		var y := top + maxf(0.0, size.y - 540.0) + shift.y
		while x < size.x:
			draw_texture(texture, Vector2(roundf(x), roundf(y)))
			x += w

## Chamas e halos; acompanha o deslocamento da camada do castelo.
class Torches extends Control:
	var host: Layer
	var clock := 0.0
	func _draw() -> void:
		var origin := Vector2(roundf(host.shift.x), roundf(host.top + maxf(0.0, size.y - 540.0)))
		for i in TORCHES.size():
			var t: Array = TORCHES[i]
			var p: Vector2 = origin + Vector2(t[0], t[1])
			var pulse := 0.5 + 0.3 * sin(clock * 7.0 + i * 2.1) + 0.2 * sin(clock * 17.0 + i)
			for r: int in [16, 11, 6]:
				draw_circle(p, r + roundf(pulse * 2.0), Color(1.0, 0.62, 0.28, 0.05 + 0.03 * pulse))
			if not t[2]:
				continue
			var tall := 4 + int(roundf(pulse * 3.0))
			var lean := int(roundf(sin(clock * 5.0 + i * 1.7)))
			draw_rect(Rect2(p + Vector2(-1, 3), Vector2(3, 4)), Color("#3A2620"))
			draw_rect(Rect2(p + Vector2(-2, 0), Vector2(5, 3)), Color("#E8762C"))
			draw_rect(Rect2(p + Vector2(-1, -tall + 2), Vector2(3, tall)), Color("#F6A23C"))
			draw_rect(Rect2(p + Vector2(lean, -tall), Vector2(1, 3)), Color("#F6A23C"))
			draw_rect(Rect2(p + Vector2(0, -tall + 4), Vector2(1, tall - 2)), Color("#FFE9A8"))

class Fallback extends Control:
	func _draw() -> void:
		var bands := [Color("#151C2B"), Color("#1D2740"), Color("#2A3154"), Color("#43395F"), Color("#6B4663"), Color("#99585C")]
		for i in bands.size():
			draw_rect(Rect2(0, size.y * i / 8.0, size.x, size.y / 8.0 + 1), bands[i])
		draw_rect(Rect2(0, size.y * 0.75, size.x, size.y * 0.25), Color("#B87353"))
		for layer in [[Color("#2B3049"), 0.62, 70.0, 0.013], [Color("#1E2438"), 0.72, 46.0, 0.021], [Color("#141A28"), 0.84, 22.0, 0.034]]:
			var pts := PackedVector2Array([Vector2(0, size.y)])
			var x := 0.0
			while x <= size.x + 8:
				pts.append(Vector2(x, roundf(size.y * layer[1] - absf(sin(x * layer[3])) * layer[2] - absf(sin(x * layer[3] * 2.7)) * layer[2] * 0.3)))
				x += 8.0
			pts.append(Vector2(size.x, size.y))
			draw_colored_polygon(pts, layer[0])

class Sparks extends Control:
	var stars: Array = []
	var embers: Array = []
	var clock := 0.0
	func _draw() -> void:
		for s in stars:
			var a := 0.35 + 0.65 * absf(sin(clock * s[2] + s[3]))
			var p := Vector2(s[0] * size.x, s[1] * size.y).round()
			draw_rect(Rect2(p, Vector2.ONE), Color(1, 0.97, 0.86, a))
			if s[4] and a > 0.85:
				for d: Vector2 in [Vector2.LEFT, Vector2.RIGHT, Vector2.UP, Vector2.DOWN]:
					draw_rect(Rect2(p + d, Vector2.ONE), Color(1, 0.97, 0.86, (a - 0.6) * 0.8))
		for e in embers:
			var t := fposmod(clock * e[2] + e[3], 1.0)
			var p := Vector2(fposmod(e[0] * size.x + sin(clock * 0.7 + e[3] * 20.0) * 14.0 + t * 40.0, size.x), size.y * (1.02 - t * e[1])).round()
			var glow := sin(t * PI)
			var c: Color = Color("#FFC861") if e[4] else Color("#F08A3C")
			draw_rect(Rect2(p - Vector2.ONE, Vector2(3, 3)), Color(c, glow * 0.18))
			draw_rect(Rect2(p, Vector2.ONE), Color(c, glow))

var _layers: Array[Layer] = []
var _sky: Sparks
var _embers: Sparks
var _mouse := Vector2.ZERO
var _tint: ColorRect
var _torches: Torches

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	clip_contents = true
	_sky = _sparks(true)
	_embers = _sparks(false)
	var defs: Array = Art.manifest.get("backgrounds", {}).get("menu", []) if Art.manifest.get("backgrounds", {}).get("menu", []) is Array else []
	if defs.is_empty() or not ResourceLoader.exists(str(defs[0].file)):
		_full(Fallback.new())
		add_child(_sky)
	else:
		for i in defs.size():
			var l := Layer.new()
			l.texture = Art.texture(str(defs[i].file))
			l.speed = float(defs[i].get("speed", 0))
			l.top = float(defs[i].get("y", 0))
			l.drift_speed = float(defs[i].get("drift", 0))
			_full(l)
			_layers.append(l)
			if i == 0:
				add_child(_sky)
			_animate(l, str(defs[i].file))
	add_child(_embers)
	_tint = ColorRect.new()
	_tint.color = Color(0.05, 0.07, 0.12, dim)
	_full(_tint)

func _animate(l: Layer, file: String) -> void:
	var m := ShaderMaterial.new()
	m.shader = LAYER_SHADER
	if "_mid" in file:
		var rects: Array[Vector4] = []
		for f: Array in CASTLE_FLAGS:
			rects.append(Vector4(CASTLE.x + f[0] + 1, f[1] - 2, f[2] + 1, f[3] + 5))
		m.set_shader_parameter("flags", rects)
		m.set_shader_parameter("flag_count", rects.size())
		m.set_shader_parameter("windows", 0.22)
		_torches = Torches.new()
		_torches.host = l
		_full(_torches)
	elif "_front" in file:
		m.set_shader_parameter("flags", [FRONT_FLAG])
		m.set_shader_parameter("flag_count", 1)
	elif "_lake" in file:
		m.set_shader_parameter("ripple", 1.4)
	else:
		return
	l.material = m

func _full(c: Control) -> void:
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(c)
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

func _sparks(is_sky: bool) -> Sparks:
	var s := Sparks.new()
	s.set_anchors_preset(Control.PRESET_FULL_RECT)
	s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	if is_sky:
		for i in 70:
			s.stars.append([rng.randf(), pow(rng.randf(), 1.4) * 0.42, rng.randf_range(0.4, 1.7), rng.randf() * TAU, i % 9 == 0])
	else:
		for i in 26:
			s.embers.append([rng.randf(), rng.randf_range(0.35, 0.9), rng.randf_range(0.03, 0.08), rng.randf(), i % 2 == 0])
	return s

func _process(delta: float) -> void:
	var target := ((get_local_mouse_position() / size.max(Vector2.ONE)) - Vector2(0.5, 0.5)).clampf(-0.5, 0.5)
	_mouse = _mouse.lerp(target, 1.0 - exp(-delta * 3.0))
	for l in _layers:
		l.drift += l.drift_speed * delta
		l.shift = Vector2(-_mouse.x * l.speed * 34.0, 0)
		l.queue_redraw()
	if _torches:
		_torches.clock += delta
		_torches.queue_redraw()
	for s: Sparks in [_sky, _embers]:
		s.clock += delta
		s.queue_redraw()
