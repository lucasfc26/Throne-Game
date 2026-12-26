extends Node
## Acesso unico aos assets gerados por tools/art (ver documentation/ART_GUIDE.md). Se algo faltar, devolve um provisorio visivel.
const GROUPS := ["units", "characters", "portraits", "effects", "terrain", "decor", "buildings", "fort", "dungeons", "ui", "icons", "backgrounds"]
var manifest := {}
var _frames := {}
var _atlas := {}
var _placeholder: Texture2D
var _team_shader: Shader = preload("res://shaders/team_color.gdshader")

func _enter_tree() -> void:
	for group in GROUPS:
		var path := "res://assets/manifest/%s.json" % group
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null
		manifest[group] = data if data is Dictionary else {}
	var img := Image.create(16, 16, false, Image.FORMAT_RGBA8)
	img.fill(Color("#A83D3D"))
	img.fill_rect(Rect2i(2, 2, 12, 12), Color("#303D50"))
	_placeholder = ImageTexture.create_from_image(img)

func has(group: String, id: String) -> bool:
	return manifest.get(group, {}).has(id)

func texture(path: String) -> Texture2D:
	return load(path) if ResourceLoader.exists(path) else _placeholder

func region(path: String, rect: Rect2) -> Texture2D:
	var key := "%s|%s" % [path, rect]
	if not _atlas.has(key):
		var tex := texture(path)
		if tex == _placeholder:
			return tex
		var a := AtlasTexture.new()
		a.atlas = tex
		a.region = rect
		a.filter_clip = true
		_atlas[key] = a
	return _atlas[key]

func _rect(e: Dictionary) -> Rect2:
	return Rect2(e.get("x", 0), e.get("y", 0), e.get("w", 16), e.get("h", 16))

## Icones 16x16 / 24x24: recursos, unidades, construcoes, tecnologias, emblemas...
func icon(id: String) -> Texture2D:
	var e: Dictionary = manifest.icons.get(id, {})
	return _placeholder if e.is_empty() else region(e.file, _rect(e))

func piece(group: String, id: String) -> Texture2D:
	var e: Dictionary = manifest.get(group, {}).get(id, {})
	return _placeholder if e.is_empty() else region(e.file, _rect(e))

func portrait(index: int) -> Texture2D:
	var p: Dictionary = manifest.portraits
	if p.is_empty():
		return _placeholder
	var s := int(p.size)
	var cols := int(p.cols)
	return region(p.file, Rect2(index % cols * s, index / cols * s, s, s))

## state: idle0..idle3, damaged, destroyed
func building(id: String, level := 1, state := "idle0") -> Texture2D:
	var e: Dictionary = manifest.buildings.get(id, {})
	if e.is_empty():
		return _placeholder
	var col := clampi(level, 1, int(e.get("levels", e.get("stages", e.get("cols", 1))))) - 1
	var row := maxi(0, (e.rows as Array).find(state)) if e.has("rows") else 0
	return region(e.file, Rect2(col * e.w, row * e.h, e.w, e.h))

## Funciona para "units", "characters" (varias animacoes) e "effects" (tira unica, animacao "default")
func frames(group: String, id: String) -> SpriteFrames:
	var key := group + "/" + id
	if _frames.has(key):
		return _frames[key]
	var sf := SpriteFrames.new()
	var e: Dictionary = manifest.get(group, {}).get(id, {})
	if e.is_empty():
		sf.add_frame("default", _placeholder)
		_frames[key] = sf
		return sf
	var anims: Dictionary = e.get("anims", {"default": {"row": 0, "frames": e.get("frames", 1), "fps": e.get("fps", 8), "loop": e.get("loop", false)}})
	for a in anims:
		if not sf.has_animation(a):
			sf.add_animation(a)
		sf.set_animation_speed(a, float(anims[a].get("fps", 8)))
		sf.set_animation_loop(a, bool(anims[a].get("loop", true)))
		for i in int(anims[a].frames):
			sf.add_frame(a, region(e.file, Rect2(i * e.w, int(anims[a].row) * e.h, e.w, e.h)))
	_frames[key] = sf
	return sf

func team_material(color: Color) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = _team_shader
	m.set_shader_parameter("team", color)
	return m

## Sprite animado ja com cor de equipe e origem nos pes.
func sprite(group: String, id: String, color := Color("#8E9194"), anim := "idle") -> AnimatedSprite2D:
	var s := AnimatedSprite2D.new()
	s.sprite_frames = frames(group, id)
	s.centered = false
	var e: Dictionary = manifest.get(group, {}).get(id, {})
	var foot: Array = e.get("foot", e.get("pivot", [e.get("w", 16) / 2.0, e.get("h", 16)]))
	s.offset = -Vector2(foot[0], foot[1])
	s.material = team_material(color)
	s.play(anim if s.sprite_frames.has_animation(anim) else s.sprite_frames.get_animation_names()[0])
	return s
