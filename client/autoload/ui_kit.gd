extends Node
## Fabrica de componentes medievais. Todas as telas usam estes blocos para manter a identidade visual.
## Usa os nine-patches de Art.manifest.ui e as fontes de assets/fonts; sem eles, cai em estilos provisorios.
signal modal_closed

const COLORS := {
	"night": Color("#151C2B"), "panel": Color("#202B3D"), "panel2": Color("#303D50"), "gold": Color("#D9A441"), "wood": Color("#65452F"),
	"stone": Color("#777B80"), "green": Color("#4E9868"), "red": Color("#A83D3D"), "water": Color("#345D83"), "ivory": Color("#E8DCC0"), "text2": Color("#AAB3C0"),
	"ink": Color("#3A2620"), "ink2": Color("#6B4E3A"), "ink_red": Color("#8A2B24"), "ink_green": Color("#2F6240"), "ink_gold": Color("#8A5A16"),
	"bad_text": Color("#F08A7A"), "good_text": Color("#8FD6A2"), "title": Color("#F2D48C"),
}
const TONES := {"good": "green", "bad": "red", "war": "red", "info": "text2", "diplomacy": "gold"}
const TONE_ICONS := {"good": "check", "bad": "warning", "war": "war", "info": "info", "diplomacy": "treaty"}
const LABEL_TYPES := {"small": "SmallLabel", "body": "BodyLabel", "title": "TitleLabel", "huge": "HugeLabel"}
const BUTTON_TYPES := {"normal": "Button", "primary": "PrimaryButton", "danger": "DangerButton", "flat": "FlatButton"}
const PANEL_TYPES := {"wood": "WoodPanel", "stone": "StonePanel", "parchment": "ParchmentPanel", "dark": "DarkPanel"}
const MAX_TOASTS := 4

var theme := Theme.new()
## Aplicado dentro de paineis de pergaminho: textos em tinta escura.
var parchment_theme := Theme.new()
var fonts := {}
var sizes := {}
var _modal_layer: CanvasLayer
var _layer: CanvasLayer
var _fade_layer: CanvasLayer
var _toasts: VBoxContainer
var _fade: ColorRect
var _modals: Array[Control] = []
var _going := ""

func _enter_tree() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_build_fonts()
	_build_theme()

func _ready() -> void:
	get_window().theme = theme
	_modal_layer = _new_layer(60)
	_layer = _new_layer(90)
	_fade_layer = _new_layer(100)
	_toasts = VBoxContainer.new()
	_toasts.theme = theme
	_toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toasts.add_theme_constant_override("separation", 3)
	_toasts.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_toasts.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_toasts.offset_top = 46
	_layer.add_child(_toasts)
	_fade = ColorRect.new()
	_fade.color = Color("#0B0F18")
	_fade.set_anchors_preset(Control.PRESET_FULL_RECT)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fade.modulate.a = 0.0
	_fade_layer.add_child(_fade)
	_build_cursor()
	_apply_window()
	Settings.changed.connect(func(key: String) -> void:
		if key == "fullscreen":
			_apply_window())
	_attach_overlay.call_deferred()

func _new_layer(index: int) -> CanvasLayer:
	var l := CanvasLayer.new()
	l.layer = index
	add_child(l)
	return l

func _attach_overlay() -> void:
	var path := "res://scripts/ui/connection_overlay.gd"
	if ResourceLoader.exists(path):
		add_child((load(path) as GDScript).new())

func _apply_window() -> void:
	var full := bool(Settings.get_value("fullscreen"))
	var is_full := DisplayServer.window_get_mode() in [DisplayServer.WINDOW_MODE_FULLSCREEN, DisplayServer.WINDOW_MODE_EXCLUSIVE_FULLSCREEN]
	if full != is_full:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN if full else DisplayServer.WINDOW_MODE_WINDOWED)

# --- tema -----------------------------------------------------------------------------------------
func _build_fonts() -> void:
	var body: Font = _font("throne_body", ThemeDB.fallback_font)
	var bold_fallback := FontVariation.new()
	bold_fallback.base_font = ThemeDB.fallback_font
	bold_fallback.variation_embolden = 0.7
	var serif := SystemFont.new()
	serif.font_names = PackedStringArray(["Palatino Linotype", "Book Antiqua", "Georgia", "serif"])
	serif.font_weight = 700
	fonts = {"body": body, "small": _font("throne_small", body), "bold": _font("throne_body_bold", bold_fallback), "title": _font("throne_title", serif)}
	fonts["huge"] = _font("throne_huge", fonts.title)
	sizes = {
		"small": _size(fonts.small, 8, 1), "body": _size(fonts.body, 10, 1), "bold": _size(fonts.bold, 10, 1),
		"title": _size(fonts.title, 15, 1), "huge": _size(fonts.huge, 30, 1 if fonts.huge != fonts.title else 2),
	}

func _font(id: String, fallback: Font) -> Font:
	var path := "res://assets/fonts/%s.fnt" % id
	if not ResourceLoader.exists(path):
		return fallback
	var f: Font = load(path)
	if f is FontFile:
		(f as FontFile).fixed_size_scale_mode = TextServer.FIXED_SIZE_SCALE_INTEGER_ONLY
	return f

func _size(font: Font, fallback: int, multiple: int) -> int:
	return (font as FontFile).fixed_size * multiple if font is FontFile and (font as FontFile).fixed_size > 0 else fallback

## Nine-patch do manifesto, com as margens de conteudo que o proprio desenho define.
## 'pad' = margens internas do estilo provisorio [esq, topo, dir, base]
func style(id: String, fallback: StyleBox, pad: Array = []) -> StyleBox:
	var e: Dictionary = Art.manifest.get("ui", {}).get(id, {})
	var box: StyleBox = fallback
	if not e.is_empty() and ResourceLoader.exists(str(e.file)):
		var s := StyleBoxTexture.new()
		s.texture = Art.texture(str(e.file))
		s.region_rect = Rect2(e.get("x", 0), e.get("y", 0), e.w, e.h)
		var m: Array = e.get("margin", [4, 4, 4, 4])
		s.texture_margin_left = m[0]; s.texture_margin_top = m[1]; s.texture_margin_right = m[2]; s.texture_margin_bottom = m[3]
		if bool(e.get("tile", false)):
			s.axis_stretch_horizontal = StyleBoxTexture.AXIS_STRETCH_MODE_TILE
			s.axis_stretch_vertical = StyleBoxTexture.AXIS_STRETCH_MODE_TILE
		box = s
		pad = e.get("content", pad)
	if pad.size() == 4:
		box.content_margin_left = pad[0]; box.content_margin_top = pad[1]; box.content_margin_right = pad[2]; box.content_margin_bottom = pad[3]
	return box

static func flat(bg: Color, border: Color, width := 1, radius := 2) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(width)
	s.set_corner_radius_all(radius)
	s.corner_detail = 1
	s.anti_aliasing = false
	return s

func _build_theme() -> void:
	theme.default_font = fonts.body
	theme.default_font_size = sizes.body
	var c := COLORS
	# textos
	for kind in LABEL_TYPES:
		var t: String = LABEL_TYPES[kind]
		theme.set_type_variation(t, "Label")
		theme.set_font("font", t, fonts[kind])
		theme.set_font_size("font_size", t, sizes[kind])
		theme.set_color("font_color", t, c.title if kind in ["title", "huge"] else c.ivory)
		theme.set_color("font_shadow_color", t, Color("#0B0F18C0") if kind in ["title", "huge"] else Color("#0B0F1880"))
		theme.set_constant("shadow_offset_x", t, 0)
		theme.set_constant("shadow_offset_y", t, 1)
		theme.set_constant("line_spacing", t, 1)
		parchment_theme.set_color("font_color", t, c.ink_red if kind in ["title", "huge"] else c.ink)
		parchment_theme.set_color("font_shadow_color", t, Color.TRANSPARENT)
	for pair in [["MissingLabel", c.bad_text, c.ink_red], ["BonusLabel", c.good_text, c.ink_green], ["MutedLabel", c.text2, c.ink2], ["GoldLabel", c.gold, c.ink_gold]]:
		theme.set_type_variation(pair[0], "Label")
		theme.set_color("font_color", pair[0], pair[1])
		parchment_theme.set_color("font_color", pair[0], pair[2])
	theme.set_type_variation("BoldLabel", "Label")
	theme.set_font("font", "BoldLabel", fonts.bold)
	theme.set_font_size("font_size", "BoldLabel", sizes.bold)
	theme.set_color("font_color", "Label", c.ivory)
	theme.set_constant("line_spacing", "Label", 1)
	parchment_theme.set_color("font_color", "Label", c.ink)
	theme.set_color("default_color", "RichTextLabel", c.ivory)
	parchment_theme.set_color("default_color", "RichTextLabel", c.ink)
	theme.set_font("normal_font", "RichTextLabel", fonts.body)
	theme.set_font("bold_font", "RichTextLabel", fonts.bold)
	theme.set_font("italics_font", "RichTextLabel", fonts.body)
	for k in ["normal_font_size", "bold_font_size", "italics_font_size", "mono_font_size"]:
		theme.set_font_size(k, "RichTextLabel", sizes.body)
	theme.set_constant("line_separation", "RichTextLabel", 1)
	# paineis
	var panel_bg := {"wood": [Color("#4A3123"), Color("#8A6238")], "stone": [Color("#2A3648"), Color("#56647A")], "parchment": [Color("#DCC9A0"), Color("#8A6238")], "dark": [Color("#151C2BF5"), Color("#3C4A60")]}
	for kind in PANEL_TYPES:
		var t: String = PANEL_TYPES[kind]
		theme.set_type_variation(t, "PanelContainer")
		theme.set_stylebox("panel", t, style("panel_" + kind, flat(panel_bg[kind][0], panel_bg[kind][1], 2), [6, 5, 6, 5] if kind == "dark" else [10, 9, 10, 9]))
	theme.set_stylebox("panel", "PanelContainer", theme.get_stylebox("panel", "StonePanel"))
	theme.set_stylebox("panel", "Panel", theme.get_stylebox("panel", "StonePanel"))
	# botoes
	var bg := {"normal": Color("#4A5A72"), "primary": Color("#B07A2A"), "danger": Color("#8A2F2F"), "flat": Color("#202B3D00")}
	for kind in BUTTON_TYPES:
		var t: String = BUTTON_TYPES[kind]
		if t != "Button":
			theme.set_type_variation(t, "Button")
		for state in ["normal", "hover", "pressed", "disabled"]:
			var base: Color = bg[kind]
			var tint: Color = {"normal": base, "hover": base.lightened(0.15), "pressed": base.darkened(0.25), "disabled": base if kind == "flat" else base.lerp(Color("#2A3140"), 0.7)}[state]
			if kind == "flat" and state != "normal" and state != "disabled":
				tint = Color("#D9A44130")
			var edge := Color.TRANSPARENT if kind == "flat" else (Color("#D9A441") if state == "hover" else Color("#1A1420"))
			var dy := 1 if state == "pressed" else 0
			theme.set_stylebox(state, t, style("button_%s_%s" % [kind, state], flat(tint, edge, 1), [8, 3 + dy, 8, 4 - dy]))
		theme.set_stylebox("hover_pressed", t, theme.get_stylebox("pressed", t))
		theme.set_stylebox("focus", t, _focus_box())
		theme.set_font("font", t, fonts.bold)
		theme.set_font_size("font_size", t, sizes.bold)
		theme.set_color("font_color", t, c.ivory if kind != "primary" else Color("#3B2212"))
		theme.set_color("font_hover_color", t, Color("#FFF6DC") if kind != "primary" else Color("#241208"))
		theme.set_color("font_focus_color", t, c.ivory if kind != "primary" else Color("#3B2212"))
		theme.set_color("font_pressed_color", t, c.title if kind != "primary" else Color("#241208"))
		theme.set_color("font_hover_pressed_color", t, c.title if kind != "primary" else Color("#241208"))
		theme.set_color("font_disabled_color", t, Color("#8790A0"))
		theme.set_color("icon_disabled_color", t, Color(1, 1, 1, 0.45))
		theme.set_color("font_outline_color", t, Color("#1A1420"))
		theme.set_constant("h_separation", t, 5)
	for k in ["font_color", "font_focus_color"]:
		parchment_theme.set_color(k, "FlatButton", c.ink)
	parchment_theme.set_color("font_hover_color", "FlatButton", c.ink_red)
	parchment_theme.set_color("font_pressed_color", "FlatButton", c.ink_red)
	# escolha unica/liga-desliga: apagado = botao comum, aceso = dourado
	theme.set_type_variation("ToggleButton", "Button")
	theme.set_stylebox("normal", "ToggleButton", theme.get_stylebox("normal", "Button"))
	for s in ["pressed", "hover_pressed"]:
		theme.set_stylebox(s, "ToggleButton", theme.get_stylebox("normal", "PrimaryButton"))
	theme.set_color("font_color", "ToggleButton", c.text2)
	theme.set_color("font_pressed_color", "ToggleButton", Color("#3B2212"))
	theme.set_color("font_hover_pressed_color", "ToggleButton", Color("#3B2212"))
	# cartao selecionavel com texto dentro: aceso ganha moldura dourada
	theme.set_type_variation("CardButton", "Button")
	var card_on := style("slot_active", flat(Color("#3A3222"), c.gold, 2), [6, 6, 6, 6])
	for s in ["normal", "disabled"]:
		theme.set_stylebox(s, "CardButton", style("slot", flat(Color("#1B2434"), Color("#56647A"), 1), [6, 6, 6, 6]))
	for s in ["pressed", "hover", "hover_pressed"]:
		theme.set_stylebox(s, "CardButton", card_on)
	# casas quadradas (icones, emblemas)
	theme.set_type_variation("SlotButton", "Button")
	var slot := style("slot", flat(Color("#1B2434"), Color("#56647A"), 1), [3, 3, 3, 3])
	var slot_on := style("slot_active", flat(Color("#3A3222"), Color("#D9A441"), 1), [3, 3, 3, 3])
	theme.set_stylebox("normal", "SlotButton", slot)
	theme.set_stylebox("disabled", "SlotButton", slot)
	for s in ["hover", "pressed", "hover_pressed"]:
		theme.set_stylebox(s, "SlotButton", slot_on)
	theme.set_stylebox("focus", "SlotButton", _focus_box())
	theme.set_type_variation("SlotPanel", "PanelContainer")
	theme.set_stylebox("panel", "SlotPanel", slot)
	# entradas de texto
	var field := style("input_field", flat(Color("#101725"), Color("#56647A"), 1), [6, 3, 6, 4])
	var field_on := style("input_focus", flat(Color("#101725"), Color("#D9A441"), 1), [6, 3, 6, 4])
	for t in ["LineEdit", "TextEdit"]:
		theme.set_stylebox("normal", t, field)
		theme.set_stylebox("focus", t, field_on)
		theme.set_stylebox("read_only", t, field)
		theme.set_color("font_color", t, c.ivory)
		theme.set_color("font_placeholder_color", t, Color("#7D8798"))
		theme.set_color("font_uneditable_color", t, c.text2)
		theme.set_color("caret_color", t, c.gold)
		theme.set_color("selection_color", t, Color("#345D83"))
	theme.set_constant("minimum_character_width", "LineEdit", 3)
	# listas suspensas
	for state in ["normal", "hover", "pressed", "disabled"]:
		theme.set_stylebox(state, "OptionButton", style("input_field" if state in ["normal", "disabled"] else "input_focus", flat(Color("#101725"), Color("#56647A") if state in ["normal", "disabled"] else Color("#D9A441"), 1), [6, 3, 16, 4]))
	for state in ["normal", "hover", "pressed", "disabled"]:
		theme.get_stylebox(state, "OptionButton").content_margin_right = 18
	theme.set_stylebox("hover_pressed", "OptionButton", theme.get_stylebox("pressed", "OptionButton"))
	theme.set_stylebox("focus", "OptionButton", _focus_box())
	theme.set_font("font", "OptionButton", fonts.body)
	theme.set_font_size("font_size", "OptionButton", sizes.body)
	theme.set_icon("arrow", "OptionButton", _glyph("arrow_down", ["#######", ".#####.", "..###..", "...#..."], c.gold))
	theme.set_constant("arrow_margin", "OptionButton", 6)
	for k in ["font_color", "font_focus_color"]:
		theme.set_color(k, "OptionButton", c.ivory)
	theme.set_color("font_hover_color", "OptionButton", Color("#FFF6DC"))
	theme.set_color("font_disabled_color", "OptionButton", c.text2)
	theme.set_stylebox("panel", "PopupMenu", style("tooltip", flat(Color("#151C2B"), Color("#D9A441"), 1), [5, 5, 5, 5]))
	theme.set_stylebox("hover", "PopupMenu", flat(Color("#D9A44140"), Color.TRANSPARENT, 0, 0))
	theme.set_color("font_color", "PopupMenu", c.ivory)
	theme.set_color("font_hover_color", "PopupMenu", Color("#FFF6DC"))
	theme.set_constant("v_separation", "PopupMenu", 5)
	theme.set_constant("item_start_padding", "PopupMenu", 4)
	theme.set_constant("item_end_padding", "PopupMenu", 4)
	theme.set_icon("radio_checked", "PopupMenu", _glyph("dot", ["..##..", ".####.", "######", "######", ".####.", "..##.."], c.gold))
	theme.set_icon("radio_unchecked", "PopupMenu", _glyph("none", ["......", "......", "......", "......", "......", "......"], c.gold))
	# caixas de marcar
	var box_rows := ["##########", "#........#", "#........#", "#........#", "#........#", "#........#", "#........#", "#........#", "#........#", "##########"]
	var on_rows := ["##########", "#......**#", "#......**#", "#.....**.#", "#**..**..#", "#.*****..#", "#..***...#", "#...*....#", "#........#", "##########"]
	for t in ["CheckBox", "CheckButton"]:
		theme.set_icon("unchecked", t, _piece_or("checkbox_off", _glyph("cb0", box_rows, Color("#8E9AAC"))))
		theme.set_icon("checked", t, _piece_or("checkbox_on", _glyph("cb1", on_rows, c.gold)))
		theme.set_icon("unchecked_disabled", t, theme.get_icon("unchecked", t))
		theme.set_icon("checked_disabled", t, theme.get_icon("checked", t))
		for s in ["normal", "hover", "pressed", "hover_pressed", "disabled"]:
			theme.set_stylebox(s, t, _empty(2, 2))
		theme.set_stylebox("focus", t, _focus_box())
		theme.set_font("font", t, fonts.body)
		theme.set_font_size("font_size", t, sizes.body)
		for k in ["font_color", "font_focus_color", "font_pressed_color"]:
			theme.set_color(k, t, c.ivory)
			parchment_theme.set_color(k, t, c.ink)
		for k in ["font_hover_color", "font_hover_pressed_color"]:
			theme.set_color(k, t, Color("#FFF6DC"))
			parchment_theme.set_color(k, t, c.ink_red)
		theme.set_color("font_disabled_color", t, Color("#8790A0"))
		theme.set_constant("h_separation", t, 5)
	# abas
	for t in ["TabBar", "TabContainer"]:
		theme.set_stylebox("tab_selected", t, style("tab_active", flat(Color("#65452F"), Color("#D9A441"), 1), [10, 4, 10, 4]))
		theme.set_stylebox("tab_unselected", t, style("tab", flat(Color("#2A3648"), Color("#1A1420"), 1), [10, 4, 10, 4]))
		theme.set_stylebox("tab_hovered", t, style("tab", flat(Color("#3A4860"), Color("#1A1420"), 1), [10, 4, 10, 4]))
		theme.set_stylebox("tab_disabled", t, theme.get_stylebox("tab_unselected", t))
		theme.set_stylebox("tab_focus", t, _empty(0, 0))
		theme.set_font("font", t, fonts.bold)
		theme.set_font_size("font_size", t, sizes.bold)
		theme.set_color("font_selected_color", t, c.title)
		theme.set_color("font_unselected_color", t, c.text2)
		theme.set_color("font_hovered_color", t, c.ivory)
	theme.set_stylebox("panel", "TabContainer", theme.get_stylebox("panel", "StonePanel"))
	# barras
	theme.set_stylebox("background", "ProgressBar", style("progress_frame", flat(Color("#101725"), Color("#1A1420"), 1, 0)))
	theme.set_stylebox("fill", "ProgressBar", style("progress_fill", flat(c.green, Color("#1A142060"), 1, 0)))
	theme.set_font_size("font_size", "ProgressBar", sizes.small)
	for t in ["VScrollBar", "HScrollBar"]:
		var track := style("scrollbar_track", flat(Color("#0F1522A0"), Color.TRANSPARENT, 0, 1), [3, 3, 3, 3])
		theme.set_stylebox("scroll", t, track)
		theme.set_stylebox("scroll_focus", t, track)
		for pair in [["grabber", "scrollbar_grabber", "#8A6238"], ["grabber_highlight", "scrollbar_grabber_hover", "#B98645"], ["grabber_pressed", "scrollbar_grabber_hover", "#D9A441"]]:
			theme.set_stylebox(pair[0], t, style(pair[1], flat(Color(pair[2]), Color("#1A1420"), 1, 1), [3, 3, 3, 3]))
	for k in ["scroll", "scroll_focus", "grabber", "grabber_highlight", "grabber_pressed"]:
		var side: StyleBox = theme.get_stylebox(k, "VScrollBar")
		side.content_margin_left = 5
		side.content_margin_right = 5
	var knob := _glyph("knob", ["..#####..", ".#*****#.", "#**ooo**#", "#*ooooo*#", "#*ooooo*#", "#*ooooo*#", "#**ooo**#", ".#*****#.", "..#####.."], Color("#1A1420"))
	for t in ["HSlider", "VSlider"]:
		theme.set_stylebox("slider", t, style("slider_track", flat(Color("#101725"), Color("#56647A"), 1, 1), [2, 2, 2, 2]))
		for k in ["grabber_area", "grabber_area_highlight"]:
			theme.set_stylebox(k, t, style("slider_fill", flat(c.gold, Color("#1A1420"), 1, 1), [2, 2, 2, 2]))
		theme.set_icon("grabber", t, _piece_or("slider_knob", knob))
		theme.set_icon("grabber_disabled", t, _piece_or("slider_knob", knob))
		theme.set_icon("grabber_highlight", t, _piece_or("slider_knob_hover", knob))
	# separadores e dicas
	for t in ["HSeparator", "VSeparator"]:
		var line := StyleBoxLine.new()
		line.color = Color("#D9A44160")
		line.thickness = 1
		line.vertical = t == "VSeparator"
		theme.set_stylebox("separator", t, style("separator_v" if line.vertical else "separator", line))
		var sep: StyleBox = theme.get_stylebox("separator", t)
		if sep is StyleBoxTexture:
			sep.content_margin_left = 3 if line.vertical else 0
			sep.content_margin_right = 0
			sep.content_margin_top = 0 if line.vertical else 7
			sep.content_margin_bottom = 0
		theme.set_constant("separation", t, 7)
	theme.set_stylebox("panel", "TooltipPanel", style("tooltip", flat(Color("#10161FF5"), Color("#D9A441"), 1), [7, 5, 7, 6]))
	theme.set_color("font_color", "TooltipLabel", c.ivory)
	theme.set_font("font", "TooltipLabel", fonts.body)
	theme.set_font_size("font_size", "TooltipLabel", sizes.body)
	theme.set_stylebox("panel", "ScrollContainer", _empty(0, 0))
	theme.set_stylebox("panel", "ItemList", field)
	for pair in [["HBoxContainer", "separation"], ["VBoxContainer", "separation"], ["GridContainer", "h_separation"], ["GridContainer", "v_separation"], ["HFlowContainer", "h_separation"], ["HFlowContainer", "v_separation"]]:
		theme.set_constant(pair[1], pair[0], 4)

func _empty(h: int, v: int) -> StyleBoxEmpty:
	var s := StyleBoxEmpty.new()
	s.content_margin_left = h; s.content_margin_right = h; s.content_margin_top = v; s.content_margin_bottom = v
	return s

func _focus_box() -> StyleBoxFlat:
	var s := flat(Color.TRANSPARENT, Color("#F2D48CB0"), 1, 1)
	s.draw_center = false
	return s

func _piece_or(id: String, fallback: Texture2D) -> Texture2D:
	return Art.piece("ui", id) if Art.has("ui", id) else fallback

## Desenha um glifo a partir de linhas de texto: '#' cor, '*' dourado claro, 'o' dourado
func _glyph(_name: String, rows: Array, color: Color) -> ImageTexture:
	var img := Image.create(str(rows[0]).length(), rows.size(), false, Image.FORMAT_RGBA8)
	for y in rows.size():
		for x in str(rows[y]).length():
			var ch: String = str(rows[y])[x]
			if ch != ".":
				img.set_pixel(x, y, {"#": color, "*": Color("#F2D48C"), "o": Color("#D9A441"), "w": Color("#F5ECD6"), "s": Color("#B9A888")}.get(ch, color))
	return ImageTexture.create_from_image(img)

func _build_cursor() -> void:
	if DisplayServer.get_name() == "headless":
		return
	var tex: Texture2D
	if Art.has("ui", "cursor"):
		tex = Art.piece("ui", "cursor")
	else:
		tex = _glyph("cursor", ["#...........", "##..........", "#w#.........", "#ww#........", "#www#.......", "#wwww#......", "#wwwww#.....", "#wwwwww#....", "#wwwwsss#...", "#wwws####...", "#ws#ws#.....", "#s#.#ws#....", "##..#ws#....", ".....##....."], Color("#1A1420"))
	var img := tex.get_image()
	if img == null:
		return
	img.convert(Image.FORMAT_RGBA8)
	if img.get_width() < 32:
		img.resize(img.get_width() * 2, img.get_height() * 2, Image.INTERPOLATE_NEAREST)
	var spot: Array = Art.manifest.get("ui", {}).get("cursor", {}).get("hotspot", [0, 0])
	var cursor := ImageTexture.create_from_image(img)
	for shape in [Input.CURSOR_ARROW, Input.CURSOR_POINTING_HAND]:
		Input.set_custom_mouse_cursor(cursor, shape, Vector2(spot[0], spot[1]))

# --- componentes ----------------------------------------------------------------------------------
## kind: small | body | title | huge. Sem cor explicita, a cor vem do painel (tinta escura no pergaminho).
func label(text: String, kind := "body", color: Color = COLORS.ivory) -> Label:
	var l := Label.new()
	l.text = text
	l.theme_type_variation = LABEL_TYPES.get(kind, "BodyLabel")
	if color != COLORS.ivory:
		l.add_theme_color_override("font_color", color)
	return l

## Texto que quebra linha dentro da largura disponivel.
func paragraph(text: String, kind := "body", color: Color = COLORS.ivory, min_width := 0.0) -> Label:
	var l := label(text, kind, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = min_width
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l

func rich(bbcode: String) -> RichTextLabel:
	var r := RichTextLabel.new()
	r.bbcode_enabled = true
	r.fit_content = true
	r.scroll_active = false
	r.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r.mouse_filter = Control.MOUSE_FILTER_PASS
	r.text = bbcode
	return r

func button(text: String, on_press := Callable(), icon_id := "", kind := "normal") -> Button:
	var b := Button.new()
	b.text = text
	b.theme_type_variation = "" if kind == "normal" else str(BUTTON_TYPES.get(kind, ""))
	b.custom_minimum_size = Vector2(20, 22)
	if icon_id != "":
		b.icon = Art.icon(icon_id)
	wire(b)
	if on_press.is_valid():
		b.pressed.connect(on_press)
	return b

func icon_button(icon_id: String, tooltip: String, on_press := Callable()) -> Button:
	var b := button("", on_press, icon_id)
	b.theme_type_variation = "SlotButton"
	b.custom_minimum_size = Vector2(24, 24)
	b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tip(b, tooltip)
	return b

## Sons e cursor padrao para qualquer botao criado fora de UI.button
func wire(b: BaseButton, press_sound := "click") -> void:
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.mouse_entered.connect(func() -> void:
		if not b.disabled:
			Sfx.play("hover"))
	b.pressed.connect(func() -> void: Sfx.play(press_sound))

## Dica com quebra automatica (o tooltip nativo nao quebra linhas)
func tip(control: Control, text: String, width := 46) -> void:
	var lines: Array[String] = []
	for raw in text.split("\n"):
		var line := ""
		for word in raw.split(" "):
			if line != "" and line.length() + word.length() + 1 > width:
				lines.append(line)
				line = word
			else:
				line = word if line == "" else line + " " + word
		lines.append(line)
	control.tooltip_text = "\n".join(lines)
	if control.mouse_filter == Control.MOUSE_FILTER_IGNORE:
		control.mouse_filter = Control.MOUSE_FILTER_PASS

func panel(kind := "stone") -> PanelContainer:
	var p := PanelContainer.new()
	p.theme_type_variation = PANEL_TYPES.get(kind, "StonePanel")
	if kind == "parchment":
		p.theme = parchment_theme
	return p

## Titulo sobre fita (cabecalho de janelas e secoes importantes)
func ribbon(text: String) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", style("title_ribbon", flat(Color("#8A2F2F"), Color("#D9A441"), 1), [24, 3, 24, 4]))
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := label(text, "title")
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	t.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	p.add_child(t)
	return p

func icon(id: String, size := 16) -> TextureRect:
	var t := TextureRect.new()
	t.texture = Art.icon(id)
	t.custom_minimum_size = Vector2(size, size)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	t.mouse_filter = Control.MOUSE_FILTER_PASS
	return t

## Brasao: escudo na cor do reino com o emblema no centro. size = lado em px (24, 32, 48...)
func emblem(emblem_id: Variant, color: Color, size := 28) -> Control:
	var e: Control = (load("res://scripts/ui/emblem_badge.gd") as GDScript).new()
	e.call("setup", str(emblem_id), color, size)
	return e

func cost_row(cost: Dictionary, available := {}) -> HBoxContainer:
	var row := hbox(5)
	for id in cost:
		var amount := ceili(float(cost[id]))
		if amount == 0:
			continue
		var cell := hbox(1)
		cell.add_child(icon(str(id), 16))
		var missing := not available.is_empty() and float(available.get(id, 0)) < float(cost[id])
		var amount_label := label(str(amount))
		if missing:
			amount_label.theme_type_variation = "MissingLabel"
		cell.add_child(amount_label)
		cell.mouse_filter = Control.MOUSE_FILTER_PASS
		cell.tooltip_text = str(Game.info("resources", id).get("name", id)) + (" (você tem %d)" % floori(float(available.get(id, 0))) if missing else "")
		row.add_child(cell)
	return row

func bar(value: float, max_value: float, color: Color = COLORS.green, size := Vector2(80, 8)) -> ProgressBar:
	var b := ProgressBar.new()
	b.show_percentage = false
	b.min_value = 0.0
	b.max_value = maxf(max_value, 0.0001)
	b.step = 0.0
	b.value = value
	b.custom_minimum_size = size
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var fill: StyleBox = theme.get_stylebox("fill", "ProgressBar").duplicate()
	if fill is StyleBoxTexture:
		(fill as StyleBoxTexture).modulate_color = color
	elif fill is StyleBoxFlat:
		(fill as StyleBoxFlat).bg_color = color
	b.add_theme_stylebox_override("fill", fill)
	return b

func scroll(content: Control) -> ScrollContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.add_child(content)
	return s

func clear(node: Node) -> void:
	for child in node.get_children():
		node.remove_child(child)
		child.queue_free()

func hbox(separation := 4) -> HBoxContainer:
	var b := HBoxContainer.new()
	b.add_theme_constant_override("separation", separation)
	return b

func vbox(separation := 4) -> VBoxContainer:
	var b := VBoxContainer.new()
	b.add_theme_constant_override("separation", separation)
	return b

func margin(content: Control, left := 4, top := 4, right := 4, bottom := 4) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", left)
	m.add_theme_constant_override("margin_top", top)
	m.add_theme_constant_override("margin_right", right)
	m.add_theme_constant_override("margin_bottom", bottom)
	m.add_child(content)
	return m

func spacer() -> Control:
	var s := Control.new()
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return s

# --- mensagens ------------------------------------------------------------------------------------
func toast(text: String, tone := "info") -> void:
	if text.strip_edges() == "" or _toasts == null:
		return
	for t in _toasts.get_children():
		if t.get_meta("text", "") == text:
			_toasts.remove_child(t)
			t.queue_free()
	while _toasts.get_child_count() >= MAX_TOASTS:
		var old := _toasts.get_child(0)
		_toasts.remove_child(old)
		old.queue_free()
	var p := panel("dark")
	if Art.has("ui", "notification"):
		p.add_theme_stylebox_override("panel", style("notification", null))
		p.theme = parchment_theme
	p.set_meta("text", text)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var row := hbox(6)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var stripe := ColorRect.new()
	stripe.color = COLORS[TONES.get(tone, "text2")]
	stripe.custom_minimum_size = Vector2(3, 0)
	stripe.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(stripe)
	var icon_id := str(TONE_ICONS.get(tone, ""))
	if Art.has("icons", icon_id):
		row.add_child(icon(icon_id))
	var l := label(text)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	if text.length() > 60:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 300
	row.add_child(l)
	p.add_child(row)
	_toasts.add_child(p)
	p.modulate.a = 0.0
	Sfx.play("error" if tone == "bad" else "notify")
	var tw := p.create_tween()
	tw.tween_property(p, "modulate:a", 1.0, 0.15)
	tw.tween_interval(clampf(2.0 + text.length() * 0.04, 2.6, 6.5))
	tw.tween_property(p, "modulate:a", 0.0, 0.35)
	tw.tween_callback(p.queue_free)

func confirm(title: String, text: String, on_yes: Callable, danger := false) -> void:
	var box := vbox(12)
	box.custom_minimum_size.x = 280
	var p := paragraph(text)
	p.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(p)
	var row := hbox(10)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	var no := button("Cancelar", close_modal)
	no.custom_minimum_size = Vector2(96, 24)
	var yes := button("Confirmar", func() -> void:
		close_modal()
		if on_yes.is_valid():
			on_yes.call(), "", "danger" if danger else "primary")
	yes.custom_minimum_size = Vector2(96, 24)
	row.add_child(no)
	row.add_child(yes)
	box.add_child(row)
	modal(title, box)
	(no if danger else yes).grab_focus.call_deferred()

## Abre 'content' numa moldura centralizada. Empilha: Esc ou X fecham apenas o de cima.
func modal(title: String, content: Control) -> Control:
	var root := Control.new()
	root.theme = theme
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new()
	dim.color = Color("#0B0F18B8")
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(dim)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(center)
	var frame := panel("wood")
	center.add_child(frame)
	var box := vbox(6)
	frame.add_child(box)
	var head := hbox(8)
	var side := Control.new()
	side.custom_minimum_size.x = 22
	head.add_child(side)
	var plaque := ribbon(title)
	plaque.size_flags_horizontal = Control.SIZE_EXPAND | Control.SIZE_SHRINK_CENTER
	head.add_child(plaque)
	head.add_child(close_button(close_modal))
	box.add_child(head)
	var limit := get_window().get_visible_rect().size.y - 78.0
	var needed := content.get_combined_minimum_size()
	if needed.y > limit:
		var s := scroll(content)
		s.custom_minimum_size = Vector2(needed.x + 12.0, limit)
		box.add_child(s)
	else:
		box.add_child(content)
	_modal_layer.add_child(root)
	_modals.append(root)
	Sfx.play("open")
	root.modulate.a = 0.0
	var tw := root.create_tween()
	tw.tween_property(root, "modulate:a", 1.0, 0.12)
	return root

func close_button(on_press: Callable) -> Button:
	var b := button("", on_press, "", "danger")
	b.custom_minimum_size = Vector2(22, 22)
	b.icon = _piece_or("close", _glyph("x", ["ww...ww", "www.www", ".wwwww.", "..www..", ".wwwww.", "www.www", "ww...ww"], Color.WHITE))
	b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	b.focus_mode = Control.FOCUS_NONE
	for s in ["normal", "hover", "pressed"]:
		var sb: StyleBox = theme.get_stylebox(s, "DangerButton").duplicate()
		sb.content_margin_left = 3; sb.content_margin_right = 3
		b.add_theme_stylebox_override(s, sb)
	b.tooltip_text = "Fechar (Esc)"
	return b

func has_modal() -> bool:
	return not _modals.is_empty()

func close_modal() -> void:
	if _modals.is_empty():
		return
	var top: Control = _modals.pop_back()
	Sfx.play("close")
	top.process_mode = Node.PROCESS_MODE_DISABLED
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_modal_layer.remove_child(top)
	top.queue_free()
	modal_closed.emit()

func close_all_modals() -> void:
	while has_modal():
		close_modal()

func _input(event: InputEvent) -> void:
	if has_modal() and event.is_action_pressed("ui_cancel"):
		close_modal()
		get_viewport().set_input_as_handled()
	elif event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_F11:
		Settings.set_value("fullscreen", not bool(Settings.get_value("fullscreen")))
		get_viewport().set_input_as_handled()

## Troca de cena com escurecimento. O ultimo destino pedido prevalece.
func go(scene_path: String) -> void:
	if not ResourceLoader.exists(scene_path):
		toast("Esta tela ainda não está disponível.", "bad")
		return
	if _going != "":
		_going = scene_path
		return
	_going = scene_path
	_fade.mouse_filter = Control.MOUSE_FILTER_STOP
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.22)
	await tw.finished
	close_all_modals()
	get_tree().change_scene_to_file(_going)
	_going = ""
	await get_tree().process_frame
	await get_tree().process_frame
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	create_tween().tween_property(_fade, "modulate:a", 0.0, 0.28)
