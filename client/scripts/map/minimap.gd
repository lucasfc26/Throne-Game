extends PanelContainer
## Minimapa: um pixel por ladrilho, cores do bioma e do dono, moldura da camera e salto ao clicar.
const COLORS := {0: "#345D83", 1: "#6C9150", 2: "#386041", 3: "#7A7468", 4: "#56643F", 5: "#CBA96B", 6: "#D3E0E8"}
const BOX := Vector2(136, 102)
var map_view: Node2D
var _area := Control.new()
var _tex: ImageTexture
var _scale := 1.0
var _blink := 0.0

func _ready() -> void:
	add_theme_stylebox_override("panel", UI.style("frame_gold", UI.flat(Color("#10161F"), Color("#D9A441"), 1), [4, 4, 4, 4]))
	_area.clip_contents = true
	_area.draw.connect(_paint)
	_area.gui_input.connect(_input_area)
	_area.mouse_default_cursor_shape = Control.CURSOR_CROSS
	_area.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_area.tooltip_text = "Clique para mover a câmera"
	add_child(_area)

func rebuild() -> void:
	var d: RefCounted = map_view.data
	if d.width == 0:
		return
	var img := Image.create(d.width, d.height, false, Image.FORMAT_RGBA8)
	var owners := {}
	var dim := {}
	for t: Dictionary in Game.view.get("territories", []):
		if t.vis == "unknown":
			continue
		if t.ownerId != null:
			owners[int(t.id)] = Game.color_of(Game.kingdom(t.ownerId).get("color"))
		if t.vis == "explored":
			dim[int(t.id)] = true
	for i in d.biome.size():
		var b: int = d.biome[i]
		var c := Color("#A98F66") if b < 0 else Color(COLORS[b])
		var t: int = d.territory[i]
		if b >= 0 and owners.has(t):
			c = c.lerp(owners[t], 0.62)
		if b >= 0 and dim.has(t):
			c = c.darkened(0.3)
		img.set_pixel(i % d.width, i / d.width, c)
	_tex = ImageTexture.create_from_image(img)
	_scale = minf(BOX.x / d.width, BOX.y / d.height)
	_area.custom_minimum_size = (Vector2(d.width, d.height) * _scale).round()
	_area.queue_redraw()

func _process(delta: float) -> void:
	if not is_visible_in_tree():
		return
	_blink += delta
	if int(_blink * 4.0) != int((_blink - delta) * 4.0):
		_area.queue_redraw()

func refresh_camera() -> void:
	_area.queue_redraw()

func _paint() -> void:
	if _tex == null:
		return
	_area.draw_texture_rect(_tex, Rect2(Vector2.ZERO, _area.size), false)
	var k: float = _area.size.x / map_view.data.size_px().x
	for t: Dictionary in Game.view.get("territories", []):
		if t.vis != "unknown" and t.capitalOf != null:
			var p: Vector2 = (map_view.data.center_px(int(t.id)) * k).round()
			_area.draw_rect(Rect2(p - Vector2(2, 2), Vector2(5, 5)), Color("#1A1420"))
			_area.draw_rect(Rect2(p - Vector2(1, 1), Vector2(3, 3)), Color("#F2D48C"))
	for a: Dictionary in Game.view.get("armies", []):
		if a.mine or int(_blink * 2.0) % 2 == 0:
			var p: Vector2 = (map_view.data.center_px(int(a.territoryId)) * k + Vector2(0, 4)).round()
			_area.draw_rect(Rect2(p - Vector2(2, 1), Vector2(4, 4)), Color("#1A1420"))
			_area.draw_rect(Rect2(p - Vector2(1, 0), Vector2(2, 2)), Game.color_of(a.color).lightened(0.4))
	var r: Rect2 = map_view.view_rect()
	var box := Rect2((r.position * k).round(), (r.size * k).round())
	_area.draw_rect(box.grow(1), Color("#1A142080"), false, 1.0)
	_area.draw_rect(box, Color("#FFF6DC"), false, 1.0)

func _input_area(event: InputEvent) -> void:
	var pressed: bool = event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT
	var dragged: bool = event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT != 0
	if pressed or dragged:
		var world: Vector2 = event.position / _area.size * map_view.data.size_px()
		map_view.focus_px(world, dragged)
		if pressed:
			Sfx.play("click")
		map_view.camera_changed.emit()
