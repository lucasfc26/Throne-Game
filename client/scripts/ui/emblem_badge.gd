extends Control
## Brasao de um reino: escudo pixelado tingido com a cor do reino + emblema.
const ROWS := [
	"####################", "#llllllllllllllllll#", "#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#",
	"#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#", "#lmmmmmmmmmmmmmmmmd#",
	"#lmmmmmmmmmmmmmmmmd#", ".#lmmmmmmmmmmmmmmd#.", ".#lmmmmmmmmmmmmmmd#.", "..#lmmmmmmmmmmmmd#..", "...#lmmmmmmmmmmd#...", "....#ddmmmmmmdd#....", "......#dddddd#......", "........####........",
]
static var _shields := {}
var _shield: Texture2D
var _icon: TextureRect

static func icon_id(emblem_id: String) -> String:
	return "emblem_" + emblem_id if Art.has("icons", "emblem_" + emblem_id) else emblem_id

static func shield(color: Color) -> Texture2D:
	var key := color.to_html()
	if not _shields.has(key):
		var img := Image.create(20, 20, false, Image.FORMAT_RGBA8)
		var tones := {"#": Color("#1A1420"), "l": color.lerp(Color("#FFF6DC"), 0.45), "m": color, "d": color.darkened(0.4)}
		for y in 20:
			for x in 20:
				var ch: String = ROWS[y][x]
				if ch == "m" and y > 9:
					img.set_pixel(x, y, color.darkened(0.16))
				elif ch != ".":
					img.set_pixel(x, y, tones[ch])
		_shields[key] = ImageTexture.create_from_image(img)
	return _shields[key]

func setup(emblem_id: String, color: Color, side: int) -> void:
	custom_minimum_size = Vector2(side, side)
	size_flags_vertical = Control.SIZE_SHRINK_CENTER
	mouse_filter = Control.MOUSE_FILTER_PASS
	_icon = TextureRect.new()
	_icon.texture = Art.icon(icon_id(emblem_id))
	_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_icon.material = Art.team_material(color)
	# os icones emblem_* ja trazem o escudo com a rampa de cor de equipe
	var complete := Art.has("icons", "emblem_" + emblem_id)
	var art := int(_icon.texture.get_width()) if complete else 16
	var inner := art * maxi(1, side / art if complete else roundi(side / 24.0))
	_icon.size = Vector2(inner, inner)
	_icon.position = ((Vector2(side, side) - _icon.size) / 2.0).floor()
	if not complete:
		_shield = shield(color)
		_icon.position.y -= floorf(side / 24.0)
	add_child(_icon)

func _draw() -> void:
	if _shield:
		draw_texture_rect(_shield, Rect2(Vector2.ZERO, custom_minimum_size), false)
