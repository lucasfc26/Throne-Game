extends Control
## Confere se team_color.gdshader preserva cores que nao sao da rampa de equipe.
func _ready() -> void:
	var img := Image.create(2, 1, false, Image.FORMAT_RGBA8)
	img.set_pixel(0, 0, Color("#808080"))
	img.set_pixel(1, 0, Color("#CC00CC"))
	var t := TextureRect.new()
	t.texture = ImageTexture.create_from_image(img)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.size = Vector2(200, 100)
	t.material = Art.team_material(Color("#3E6FD9"))
	add_child(t)
	await get_tree().create_timer(0.3).timeout
	var out := get_viewport().get_texture().get_image()
	print("cinza #808080 -> ", out.get_pixel(60, 60).to_html(false), " | equipe #3E6FD9 -> ", out.get_pixel(300, 60).to_html(false))
	get_tree().quit()
