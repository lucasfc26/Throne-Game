extends VBoxContainer
## Identificacao: convidado, conta existente ou conta nova, com endereco e teste do servidor.
signal done

const Session := preload("res://scripts/ui/session.gd")
const W := preload("res://scripts/ui/widgets.gd")
const MODES := [["guest", "Convidado"], ["login", "Entrar"], ["register", "Criar conta"]]
const HINTS := {
	"guest": "Escolha um nome e jogue agora. O acesso fica guardado neste computador.",
	"login": "Use sua conta para continuar partidas de qualquer lugar.",
	"register": "Uma conta guarda suas partidas e configurações.",
}
var _mode := "guest"
var _hint: Label
var _name: LineEdit
var _password: LineEdit
var _repeat: LineEdit
var _server: LineEdit
var _message: Label
var _submit: Button

func _ready() -> void:
	custom_minimum_size = Vector2(320, 0)
	add_theme_constant_override("separation", 7)
	var modes := W.Segmented.new(MODES, _mode)
	modes.changed.connect(func(m: Variant) -> void: _set_mode(str(m)))
	add_child(modes)
	_hint = UI.paragraph("")
	_hint.theme_type_variation = "MutedLabel"
	_hint.custom_minimum_size.y = 28
	add_child(_hint)
	_name = W.field("Seu nome (3 a 20 letras)", str(Settings.get_value("player_name")), 20)
	add_child(_name)
	_password = W.field("Senha (mínimo de 6 caracteres)", "", 72, true)
	add_child(_password)
	_repeat = W.field("Repita a senha", "", 72, true)
	add_child(_repeat)
	add_child(W.section("Servidor"))
	var server_row := UI.hbox(5)
	_server = W.field("http://127.0.0.1:8787", str(Settings.get_value("server_url")), 200)
	server_row.add_child(_server)
	server_row.add_child(UI.button("Testar", _test))
	add_child(server_row)
	_message = UI.paragraph("")
	_message.custom_minimum_size.y = 28
	add_child(_message)
	_submit = UI.button("", _send, "", "primary")
	_submit.custom_minimum_size = Vector2(150, 28)
	_submit.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	add_child(_submit)
	for f: LineEdit in [_name, _password, _repeat, _server]:
		f.text_submitted.connect(func(_t: String) -> void: _send())
	_set_mode(_mode)
	_name.grab_focus.call_deferred()

func _set_mode(mode: String) -> void:
	_mode = mode
	_hint.text = HINTS[mode]
	_password.visible = mode != "guest"
	_repeat.visible = mode == "register"
	_submit.text = {"guest": "Entrar no reino", "login": "Entrar", "register": "Criar conta"}[mode]
	_say("")

func _say(text: String, tone := "MissingLabel") -> void:
	_message.text = text
	_message.theme_type_variation = tone

func _save_server() -> void:
	Settings.set_value("server_url", _server.text.strip_edges())

func _test() -> void:
	_say("Procurando o servidor...", "MutedLabel")
	var res: Dictionary = await Session.health(_server.text)
	if is_inside_tree():
		_say(res.message, "BonusLabel" if res.ok else "MissingLabel")
		if res.ok:
			_save_server()

func _send() -> void:
	if _submit.disabled:
		return
	var n := _name.text.strip_edges()
	if n.length() < 3:
		_say("O nome precisa de ao menos 3 letras.")
		return
	if _mode != "guest" and _password.text.length() < 6:
		_say("A senha precisa de ao menos 6 caracteres.")
		return
	if _mode == "register" and _password.text != _repeat.text:
		_say("As senhas não são iguais.")
		return
	_save_server()
	_submit.disabled = true
	_say("Abrindo os portões...", "MutedLabel")
	var res: Dictionary = await Session.enter(_mode, n, _password.text)
	if not is_inside_tree():
		return
	_submit.disabled = false
	if res.ok:
		done.emit()
	else:
		Sfx.play("error")
		_say(res.message)
