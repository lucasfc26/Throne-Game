extends VBoxContainer
## Preferencias do jogador. Use dentro de UI.modal("Configurações", ...), no menu ou durante a partida.
const W := preload("res://scripts/ui/widgets.gd")

func _ready() -> void:
	custom_minimum_size.x = 400
	add_theme_constant_override("separation", 7)
	add_child(W.section("Som"))
	for v in [["volume_master", "Volume geral", "click"], ["volume_music", "Música", ""], ["volume_sfx", "Efeitos", "sword"], ["volume_ambience", "Ambiente", ""]]:
		_volume(v[0], v[1], v[2])
	add_child(W.section("Imagem e batalha"))
	_switch("fullscreen", "Tela cheia", "Também pela tecla F11.")
	_switch("battle_autoplay", "Abrir batalhas sozinho", "Mostra cada combate seu ao fim da rodada.")
	_switch("reduce_flashes", "Reduzir clarões", "Suaviza relâmpagos, explosões e tremores.")
	add_child(W.section("Conexão"))
	var status := UI.label("Conectado ao servidor, resposta em %d ms." % Net.latency_ms if Net.is_ready else "Sem conexão com o servidor.")
	status.theme_type_variation = "MutedLabel"
	add_child(status)

func _volume(key: String, title: String, sample: String) -> void:
	var row := UI.hbox(8)
	var slider := HSlider.new()
	slider.max_value = 1.0
	slider.step = 0.05
	slider.value = float(Settings.get_value(key))
	slider.custom_minimum_size = Vector2(170, 18)
	slider.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var amount := W.muted("%d%%" % roundi(slider.value * 100))
	amount.custom_minimum_size.x = 34
	amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	slider.value_changed.connect(func(v: float) -> void:
		Settings.set_value(key, v)
		amount.text = "%d%%" % roundi(v * 100))
	slider.drag_ended.connect(func(_c: bool) -> void:
		if sample != "":
			Sfx.play(sample))
	row.add_child(slider)
	row.add_child(amount)
	add_child(W.row(title, "", row))

func _switch(key: String, title: String, hint: String) -> void:
	var s := W.Segmented.new([[true, "Sim"], [false, "Não"]], bool(Settings.get_value(key)))
	s.custom_minimum_size.x = 100
	s.changed.connect(func(v: Variant) -> void: Settings.set_value(key, v))
	add_child(W.row(title, hint, s))
