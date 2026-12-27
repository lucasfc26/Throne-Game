extends "res://scripts/ui/shell_screen.gd"
## Nova sala: nome, senha e todas as regras da partida.
const Form := preload("res://scripts/ui/match_config_form.gd")
var form: HBoxContainer
var _name: LineEdit
var _password: LineEdit
var _create: Button
var _summary: Label

func _ready() -> void:
	build_frame("Criar sala", Vector2(800, 490), "Salas")
	balance_header()
	var top := UI.hbox(8)
	top.add_child(UI.label("Nome da sala"))
	_name = W.field("Ex.: Guerra dos Sete Vales", ("Reinos de %s" % str(Net.user.get("name", ""))).strip_edges() if Net.user.has("name") else "", 40)
	top.add_child(_name)
	top.add_child(UI.label("Senha"))
	_password = W.field("Sem senha", "", 40, true)
	_password.size_flags_horizontal = Control.SIZE_FILL
	_password.custom_minimum_size.x = 150
	top.add_child(_password)
	body.add_child(top)
	form = Form.new()
	form.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(form)
	var foot := UI.hbox(10)
	_summary = UI.paragraph("")
	_summary.theme_type_variation = "MutedLabel"
	_summary.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_summary.custom_minimum_size.y = 28
	foot.add_child(_summary)
	_create = UI.button("Abrir a sala", _submit, "kingdom" if Art.has("icons", "kingdom") else "", "primary")
	_create.custom_minimum_size = Vector2(150, 30)
	_create.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	foot.add_child(_create)
	body.add_child(foot)
	form.changed.connect(_refresh)
	_refresh()

func go_back() -> void:
	UI.go(Session.BROWSER)

func _refresh() -> void:
	var c: Dictionary = form.config
	var trouble: String = form.problem()
	_create.disabled = trouble != ""
	_summary.theme_type_variation = "MissingLabel" if trouble != "" else "MutedLabel"
	_summary.text = trouble if trouble != "" else "%s, até %d reinos. Vence quem alcançar: %s." % [T.rounds(c.rounds), int(c.maxPlayers), ", ".join(PackedStringArray(T.victories(c))).to_lower() if not T.victories(c).is_empty() else "o maior prestígio ao fim"]

func _submit() -> void:
	var n := _name.text.strip_edges()
	if n.length() < 3:
		UI.toast("O nome da sala precisa de ao menos 3 letras.", "bad")
		_name.grab_focus()
		return
	_create.disabled = true
	var res: Dictionary = await Session.create_room(n, _password.text, form.config)
	if res.ok:
		UI.go(Session.ROOM)
		return
	UI.toast(res.message, "bad")
	if is_inside_tree():
		_create.disabled = false
