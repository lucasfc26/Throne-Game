extends PanelContainer
## Moldura comum dos paineis da partida: cabecalho com icone, titulo e fechar; corpo reconstruido a cada estado novo.
const Kit := preload("res://scripts/panels/kit.gd")

var screen: Node                 # scenes/world_map/world_map.gd
var title := ""
var icon_id := ""
var wanted_width := 560
var args := {}
var body: VBoxContainer
var _scrolls := {}
var _scroll_pos := {}
var _busy := false

func _init() -> void:
	theme_type_variation = "WoodPanel"

func setup(owner_screen: Node, options := {}) -> void:
	screen = owner_screen
	args = options
	mouse_filter = Control.MOUSE_FILTER_STOP
	opened()
	refresh()

## Para sobrescrever
func opened() -> void:
	pass
func closing() -> void:
	pass
func build() -> void:
	pass

func refresh() -> void:
	if Game.view.is_empty():
		return
	for key in _scrolls:
		if is_instance_valid(_scrolls[key]):
			_scroll_pos[key] = (_scrolls[key] as ScrollContainer).scroll_vertical
	_scrolls.clear()
	UI.clear(self)
	var root: VBoxContainer = UI.vbox(5)
	add_child(root)
	root.add_child(header())
	body = UI.vbox(5)
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(body)
	build()
	_restore.call_deferred()

func header() -> Control:
	var h: HBoxContainer = UI.hbox(6)
	if icon_id != "":
		h.add_child(Kit.icon(icon_id, 16))
	var l: Label = UI.label(title, "title")
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.clip_text = true
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	h.add_child(l)
	header_extra(h)
	h.add_child(UI.close_button(close))
	return h

func header_extra(_row: HBoxContainer) -> void:
	pass

func close() -> void:
	screen.close_panel(self)

func _restore() -> void:
	await get_tree().process_frame
	for key in _scrolls:
		if _scroll_pos.has(key) and is_instance_valid(_scrolls[key]):
			(_scrolls[key] as ScrollContainer).scroll_vertical = _scroll_pos[key]

## Area rolavel que mantem a posicao entre atualizacoes
func scroller(key: String, content: Control) -> ScrollContainer:
	var padded: MarginContainer = UI.margin(content, 0, 0, 5, 2)
	var s: ScrollContainer = UI.scroll(padded)
	_scrolls[key] = s
	return s

func reset_scroll(key: String) -> void:
	_scrolls.erase(key)
	_scroll_pos.erase(key)

## Envia uma ordem uma unica vez, mesmo com cliques repetidos
func order(data: Dictionary, sound := "click", done := "") -> bool:
	if _busy:
		return false
	_busy = true
	var res: Dictionary = await screen.submit(data)
	_busy = false
	if res.ok:
		Sfx.play(sound)
		if done != "":
			UI.toast(done, "good")
	return res.ok

func diplomacy(action: Dictionary, sound := "treaty", done := "") -> bool:
	if _busy:
		return false
	_busy = true
	var res: Dictionary = await screen.diplomacy(action)
	_busy = false
	if res.ok:
		Sfx.play(sound)
		if done != "":
			UI.toast(done, "good")
	return res.ok
