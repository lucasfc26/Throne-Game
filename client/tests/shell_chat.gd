extends "res://tests/shell_menu.gd"
func _ready() -> void:
	Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	theme = UI.theme
	Game.game_id = "g"
	Game.view = {"me": {"id": "k0"}, "kingdoms": [{"id": "k0", "name": "Avalon", "relation": "self", "alive": true, "met": true}, {"id": "k1", "name": "Valdoria", "relation": "war", "alive": true, "met": true}, {"id": "k2", "name": "Norhaven", "relation": "alliance", "alive": true, "met": true}]}
	var chat: Control = (load("res://scenes/interface/chat_panel.tscn") as PackedScene).instantiate()
	chat.position = Vector2(20, 20)
	chat.size = Vector2(260, 220)
	add_child(chat)
	for i in 6:
		Game.on_push("chat.message", {"id": str(i), "channel": ["global", "private", "alliance"][i % 3], "fromId": "k1", "fromName": "Valdoria", "color": "crimson", "toId": "k0", "text": "Mensagem número %d vinda do front." % i, "at": i})
	await _shot("chat_global")
	chat.open_private("k2")
	await _shot("chat_private")
	print("nao lidas: ", chat.unread_total())
	get_tree().quit()
