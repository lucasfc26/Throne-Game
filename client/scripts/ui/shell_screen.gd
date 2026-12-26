extends Control
## Base das telas do shell: cenario escurecido, moldura com titulo e botao de voltar.
const Session := preload("res://scripts/ui/session.gd")
const Backdrop := preload("res://scripts/ui/menu_backdrop.gd")
const W := preload("res://scripts/ui/widgets.gd")
const T := preload("res://scripts/ui/match_text.gd")

var body: VBoxContainer
var header: HBoxContainer
var _frame: PanelContainer

func build_frame(title: String, frame_size: Vector2, back_text := "Menu", side_width := 96) -> void:
	theme = UI.theme
	var backdrop := Backdrop.new()
	backdrop.dim = 0.45
	add_child(backdrop)
	var center := CenterContainer.new()
	add_child(center)
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_frame = UI.panel("wood")
	_frame.custom_minimum_size = frame_size
	center.add_child(_frame)
	var box := UI.vbox(6)
	_frame.add_child(box)
	header = UI.hbox(8)
	header.custom_minimum_size.y = 30
	box.add_child(header)
	var back := UI.button(back_text, go_back, "back" if Art.has("icons", "back") else "")
	back.custom_minimum_size.x = 96
	back.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var side := UI.hbox(0)
	side.custom_minimum_size.x = side_width
	side.add_child(back)
	header.add_child(side)
	var plaque := UI.ribbon(title)
	plaque.size_flags_horizontal = Control.SIZE_EXPAND | Control.SIZE_SHRINK_CENTER
	header.add_child(plaque)
	body = UI.vbox(7)
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	box.add_child(body)
	_frame.modulate.a = 0.0
	create_tween().tween_property(_frame, "modulate:a", 1.0, 0.25)

func balance_header() -> void:
	var pad := Control.new()
	pad.custom_minimum_size.x = 96
	header.add_child(pad)

func go_back() -> void:
	UI.go(Session.MENU)

func _unhandled_key_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		go_back()
