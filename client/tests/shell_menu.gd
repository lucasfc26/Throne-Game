extends Control
## Capturas do menu e das janelas do shell. Uso: --suffix=768 para outra resolucao.
func _ready() -> void:
	Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	Settings._values["session_token"] = ""
	await _open("res://scenes/main_menu/main_menu.tscn")
	await _shot("menu", 2.2)
	await _shot("menu_b", 0.25)
	var menu := get_child(0)
	menu._login(Callable())
	await _shot("login")
	UI.close_modal()
	menu._on_settings()
	await _shot("settings")
	UI.close_modal()
	menu._on_credits()
	await _shot("credits")
	UI.close_modal()
	Net.reconnecting.emit(3)
	await _shot("reconnect")
	Net.connected.emit()
	UI.close_all_modals()
	await _open("res://scenes/lobby/create_match.tscn")
	for i in 5:
		get_child(0).form.show_tab(i)
		await _shot("create_%d" % i, 0.7)
	await _open("res://scenes/lobby/lobby_browser.tscn")
	await _shot("browser_empty", 0.8)
	var items := []
	var names := ["Guerra dos Sete Vales", "Treino de domingo", "Só veteranos", "A última coroa do norte gelado", "Mesa da taverna", "Reinos de Lia", "Sangue e ouro", "Cerco sem fim", "Paz armada"]
	for i in 9:
		items.append({"id": str(i), "code": "ABCDE%d" % i, "name": names[i], "hasPassword": i % 3 == 2, "players": i % 4 + 1, "maxPlayers": 4, "preset": ["quick", "era", "conquest", "custom"][i % 4], "hostName": ["Lucas", "Marina", "Duque de Ferro"][i % 3], "status": "in_game" if i > 5 else "open", "round": i * 2 if i > 5 else null, "mine": i == 6})
	get_child(0).show_items(items)
	await _shot("browser", 0.8)
	get_tree().quit()

func _open(path: String) -> void:
	UI.clear(self)
	add_child((load(path) as PackedScene).instantiate())
	await get_tree().process_frame

func _shot(id: String, wait := 0.5) -> void:
	await get_tree().create_timer(wait).timeout
	var path := ProjectSettings.globalize_path("res://../.tools/preview/shell_%s%s.png" % [id, Settings.arg("suffix")])
	get_viewport().get_texture().get_image().save_png(path)
