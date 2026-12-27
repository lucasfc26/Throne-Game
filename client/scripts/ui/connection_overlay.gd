extends CanvasLayer
## Aviso global de conexao: tentativas de reconexao e perda de sessao, em qualquer tela.
const Session := preload("res://scripts/ui/session.gd")
var _root: Control
var _title: Label
var _text: Label
var _wheel: Control
var _button: Button
var _lost := false

class Wheel extends Control:
	var angle := 0.0
	func _process(delta: float) -> void:
		angle += delta * 5.0
		queue_redraw()
	func _draw() -> void:
		for i in 8:
			var a := TAU * i / 8.0
			var lit := fposmod(angle - a, TAU) / TAU
			draw_rect(Rect2((size / 2.0 + Vector2.from_angle(a) * 11.0 - Vector2(2, 2)).round(), Vector2(4, 4)), Color("#4A3A22").lerp(Color("#F2D48C"), 1.0 - lit))

func _ready() -> void:
	layer = 95
	visible = false
	_root = Control.new()
	_root.theme = UI.theme
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_root)
	var dim := ColorRect.new()
	dim.color = Color("#0B0F18C8")
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(dim)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(center)
	var frame := UI.panel("wood")
	center.add_child(frame)
	var box := UI.vbox(10)
	box.custom_minimum_size.x = 300
	frame.add_child(box)
	_title = UI.label("", "title")
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(_title)
	_wheel = Wheel.new()
	_wheel.custom_minimum_size = Vector2(32, 32)
	_wheel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	box.add_child(_wheel)
	_text = UI.paragraph("")
	_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(_text)
	_button = UI.button("", _leave)
	_button.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_button.custom_minimum_size = Vector2(140, 26)
	box.add_child(_button)
	Net.reconnecting.connect(_on_reconnecting)
	Net.connected.connect(_on_connected)
	Net.session_lost.connect(_on_lost)

func _on_reconnecting(attempt: int) -> void:
	if _lost:
		return
	_title.text = "Conexão perdida"
	_text.text = "Os mensageiros procuram o caminho de volta.\nTentativa %d" % attempt
	_button.text = "Desistir e ir ao menu"
	_wheel.visible = true
	visible = true

func _on_connected() -> void:
	if visible and not _lost:
		UI.toast("Conexão restabelecida.", "good")
	_lost = false
	visible = false

func _on_lost(reason: String, code: String) -> void:
	_lost = true
	# conta aberta em outro lugar: o token continua valido, mas nao voltamos sozinhos
	Session.auto_resume = false
	_title.text = "Versão diferente" if code == "VERSION" else "Sessão encerrada"
	_text.text = reason if reason != "" else "Entre novamente para continuar."
	_button.text = "Voltar ao menu"
	_wheel.visible = false
	visible = true

func _leave() -> void:
	visible = false
	_lost = false
	Net.close()
	Game.lobby = {}
	Game.reset_match()
	UI.go(Session.MENU)

func _input(event: InputEvent) -> void:
	if visible and event is InputEventKey:
		if _lost and event.is_action_pressed("ui_accept"):
			_leave.call_deferred()
		get_viewport().set_input_as_handled()
