extends "res://scripts/panels/base.gd"
## Menu da partida: preferencias do mapa, configuracoes, abandonar e sair.
func _init() -> void:
	super()
	title = "Menu"
	icon_id = "settings"
	wanted_width = 250

func build() -> void:
	body.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	var c := CheckBox.new()
	c.text = "Rolar ao tocar a borda da tela"
	c.button_pressed = screen.map_view.edge_scroll
	c.toggled.connect(screen.set_edge_scroll)
	body.add_child(c)
	var auto := CheckBox.new()
	auto.text = "Assistir às minhas batalhas"
	auto.button_pressed = bool(Settings.get_value("battle_autoplay"))
	auto.toggled.connect(func(on: bool) -> void: Settings.set_value("battle_autoplay", on))
	body.add_child(auto)
	body.add_child(HSeparator.new())
	body.add_child(Kit.button("Relatórios e batalhas", func() -> void: screen.open_panel("report"), "scroll"))
	body.add_child(Kit.button("Lições do conselho", func() -> void:
		screen.close_drawer()
		screen.start_guide(), "book"))
	body.add_child(Kit.button("Configurações", func() -> void: screen.open_settings(), "settings"))
	body.add_child(Kit.button("Sair para as salas", func() -> void:
		UI.confirm("Sair da partida", "Seu reino continua no servidor e você pode voltar pela lista de salas ou pela tela inicial. Sair agora?", screen.leave), "door"))
	body.add_child(Kit.button("Abandonar o reino", func() -> void:
		UI.confirm("Abandonar o reino", "Abandonar entrega seu trono: a partida segue sem você. Não há como desfazer. Continuar?", screen.abandon, true), "flag", "danger"))
	body.add_child(HSeparator.new())
	body.add_child(Kit.para("WASD ou setas movem o mapa. A roda do mouse aproxima. Dois cliques centralizam. Espaço confirma a rodada. Esc fecha o painel de cima.", UI.COLORS.text2))
