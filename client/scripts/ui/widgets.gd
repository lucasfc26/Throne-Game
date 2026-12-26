extends RefCounted
## Controles compostos do shell: escolha segmentada, contador, chave liga/desliga, linha de formulario.

## Uma opcao entre varias. options = [[valor, "Texto", "dica"], ...]
class Segmented extends HBoxContainer:
	signal changed(value: Variant)
	var value: Variant
	var _buttons: Array[Button] = []
	var _values: Array = []

	func _init(options: Array, initial: Variant) -> void:
		add_theme_constant_override("separation", 2)
		for o in options:
			var b := UI.button(str(o[1]))
			b.theme_type_variation = "ToggleButton"
			b.toggle_mode = true
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			if o.size() > 2:
				UI.tip(b, str(o[2]))
			var v: Variant = o[0]
			b.pressed.connect(func() -> void: _pick(v))
			_buttons.append(b)
			_values.append(v)
			add_child(b)
		set_value(initial)

	func set_value(v: Variant) -> void:
		value = v
		for i in _buttons.size():
			_buttons[i].set_pressed_no_signal(_same(_values[i], v))

	func set_enabled(on: bool) -> void:
		for b in _buttons:
			b.disabled = not on

	func _same(a: Variant, b: Variant) -> bool:
		return is_equal_approx(float(a), float(b)) if (a is int or a is float) and (b is int or b is float) else str(a) == str(b)

	func _pick(v: Variant) -> void:
		set_value(v)
		changed.emit(v)

## Numero com botoes - e +. 'format' transforma o valor em texto.
class Stepper extends HBoxContainer:
	signal changed(value: float)
	var value := 0.0
	var _steps: Array = []
	var _text: Label
	var _minus: Button
	var _plus: Button
	var _format: Callable

	## steps: lista crescente de valores permitidos
	func _init(steps: Array, initial: float, format := Callable(), width := 74) -> void:
		_steps = steps
		_format = format
		add_theme_constant_override("separation", 2)
		_minus = UI.button("-", _move.bind(-1))
		_plus = UI.button("+", _move.bind(1))
		var plate := PanelContainer.new()
		plate.theme_type_variation = "SlotPanel"
		plate.custom_minimum_size = Vector2(width, 22)
		_text = UI.label("")
		_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_text.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		plate.add_child(_text)
		for n: Control in [_minus, plate, _plus]:
			add_child(n)
		_minus.custom_minimum_size.x = 24
		_plus.custom_minimum_size.x = 24
		set_value(initial)

	func set_value(v: float) -> void:
		value = v
		_text.text = str(_format.call(v)) if _format.is_valid() else str(int(v))
		_minus.disabled = v <= float(_steps[0])
		_plus.disabled = v >= float(_steps[-1])

	func _move(dir: int) -> void:
		var best := value
		if dir > 0:
			for s in _steps:
				if float(s) > value + 0.0001:
					best = float(s)
					break
		else:
			for i in range(_steps.size() - 1, -1, -1):
				if float(_steps[i]) < value - 0.0001:
					best = float(_steps[i])
					break
		set_value(best)
		changed.emit(best)

static func check(text: String, on: bool, tooltip := "") -> CheckBox:
	var c := CheckBox.new()
	c.text = text
	c.button_pressed = on
	UI.wire(c)
	if tooltip != "":
		UI.tip(c, tooltip)
	return c

static func field(placeholder := "", text := "", max_length := 0, secret := false) -> LineEdit:
	var e := LineEdit.new()
	e.placeholder_text = placeholder
	e.text = text
	e.max_length = max_length
	e.secret = secret
	e.custom_minimum_size = Vector2(80, 22)
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return e

## Titulo + explicacao curta a esquerda, controle a direita.
static func row(title: String, hint: String, control: Control, title_width := 150) -> HBoxContainer:
	var h := UI.hbox(10)
	var texts := UI.vbox(0)
	texts.custom_minimum_size.x = title_width
	texts.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	texts.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var t := UI.label(title)
	t.theme_type_variation = "BoldLabel"
	texts.add_child(t)
	if hint != "":
		var p := UI.paragraph(hint, "small")
		p.theme_type_variation = "MutedLabel"
		texts.add_child(p)
	h.add_child(texts)
	control.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(control)
	return h

static func section(title: String) -> VBoxContainer:
	var v := UI.vbox(1)
	var l := UI.label(title)
	l.theme_type_variation = "GoldLabel"
	v.add_child(l)
	v.add_child(HSeparator.new())
	return v

static func muted(text: String) -> Label:
	var l := UI.label(text)
	l.theme_type_variation = "MutedLabel"
	return l

static func bold(text: String) -> Label:
	var l := UI.label(text)
	l.theme_type_variation = "BoldLabel"
	return l
