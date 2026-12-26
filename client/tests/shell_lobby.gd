extends "res://tests/shell_menu.gd"
## Sala de espera com dados simulados (LobbyView de protocol.ts).
func _member(i: int, extra := {}) -> Dictionary:
	var colors := ["blue", "crimson", "emerald", "purple", "gold", "cyan", "orange", "silver"]
	var emblems := ["lion", "eagle", "wolf", "tower", "sword", "tree", "crown", "dragon"]
	var names := ["Avalon", "Valdoria", "Norhaven", "Ravenholt", "Areia Branca", "Lago Fundo", "Pedra Alta", "Alvorada"]
	var m := {"id": "m%d" % i, "userId": "u%d" % i, "name": ["Lucas", "Marina", "Caio", "Bia", "Rui", "Nara", "Teo", "Iris"][i], "isBot": false, "isHost": i == 0, "ready": i % 2 == 0, "online": true, "kingdomName": names[i], "color": colors[i], "emblem": emblems[i]}
	m.merge(extra, true)
	return m

func _ready() -> void:
	Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	Net.user = {"id": "u0", "name": "Lucas", "guest": true}
	var config: Dictionary = (Game.info("presets", "quick").config as Dictionary).duplicate(true)
	var bot := {"isBot": true, "userId": null, "difficulty": "hard", "ready": true}
	Game.lobby = {"id": "l", "code": "KXRTPA", "name": "Guerra dos Sete Vales", "hasPassword": false, "hostId": "u0", "config": config, "status": "open", "members": [_member(0), _member(1), _member(2, bot)]}
	Game.chat.assign([
		{"id": "1", "channel": "system", "fromId": null, "fromName": "", "color": null, "text": "Marina entrou na sala.", "at": 1},
		{"id": "2", "channel": "lobby", "fromId": "u1", "fromName": "Marina", "color": "crimson", "text": "Boa noite! Quem fica com o norte?", "at": 2},
		{"id": "3", "channel": "lobby", "fromId": "u0", "fromName": "Lucas", "color": "blue", "text": "Eu. E [b]nada[/b] de alianças desta vez, vamos resolver tudo no campo de batalha.", "at": 3}])
	await _open("res://scenes/lobby/lobby_room.tscn")
	await _shot("room", 0.9)
	get_child(0)._edit_rules()
	await _shot("room_rules", 0.7)
	UI.close_modal()
	Net.user = {"id": "u3", "name": "Bia", "guest": true}
	config.maxPlayers = 8
	config.preset = "custom"
	config.victory.economic = true
	config.victory.diplomatic = true
	Game.lobby.config = config
	Game.lobby.members = range(8).map(func(i: int) -> Dictionary: return _member(i, {"online": i != 6} if i < 6 else bot))
	Game.lobby_changed.emit()
	await _shot("room_full", 0.8)
	get_tree().quit()
