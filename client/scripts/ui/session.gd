extends RefCounted
## Fluxo de sessao: entrar, retomar com o token guardado, sair e abrir partidas/salas.
const MENU := "res://scenes/main_menu/main_menu.tscn"
const BROWSER := "res://scenes/lobby/lobby_browser.tscn"
const CREATE := "res://scenes/lobby/create_match.tscn"
const ROOM := "res://scenes/lobby/lobby_room.tscn"
const WORLD := "res://scenes/world_map/world_map.tscn"
## Falso depois de "conectou em outro lugar", para dois clientes nao se derrubarem em ciclo.
static var auto_resume := true
## O token da loja vale por poucos minutos: depois da primeira entrada, o jogo segue com a sessão do servidor.
static var _store_entered := false

static func from_store() -> bool:
	return OS.get_environment("MASEL_LAUNCH_TOKEN").strip_edges() != ""

## action: guest | login | register
static func enter(action: String, name: String, password := "") -> Dictionary:
	var body := {"name": name.strip_edges()}
	if action != "guest":
		body["password"] = password
	var res: Dictionary = await Net.http_auth(action, body)
	if not res.ok:
		return res
	Settings.set_value("player_name", body.name)
	Settings.set_value("session_token", str(res.data.get("token", "")))
	return await resume()

static func enter_masel() -> Dictionary:
	if _store_entered and str(Settings.get_value("session_token")) != "":
		return await resume()
	var launch := OS.get_environment("MASEL_LAUNCH_TOKEN").strip_edges()
	if launch == "":
		return Net.fail("UNAUTHENTICATED", "Abra o jogo pela MaselCorp Games.")
	var res: Dictionary = await Net.http_auth("masel", {"token": launch})
	if not res.ok:
		if res.code == "UNAUTHENTICATED":
			res.message = "O acesso pela loja expirou. Feche o jogo e abra de novo pela MaselCorp Games."
		return res
	_store_entered = true
	var user: Variant = res.data.get("user", {})
	if user is Dictionary:
		Settings.set_value("player_name", str(user.get("name", "")))
	Settings.set_value("session_token", str(res.data.get("token", "")))
	return await resume()

static func resume() -> Dictionary:
	var token := str(Settings.get_value("session_token"))
	if token == "":
		return Net.fail("UNAUTHENTICATED", "Entre para continuar.")
	var res: Dictionary = await Net.open(token)
	if res.ok:
		auto_resume = true
	else:
		if res.code == "UNAUTHENTICATED":
			Settings.set_value("session_token", "")
		Net.close()
	return res

static func logout() -> void:
	Settings.set_value("session_token", "")
	Net.close()
	Net.user = {}
	Game.lobby = {}
	Game.reset_match()

static func in_room() -> bool:
	return not Game.lobby.is_empty() and str(Game.lobby.get("status", "open")) != "in_game"

## Garante que nao ha outra sala aberta antes de criar ou entrar em uma.
static func leave_room() -> void:
	if not Game.lobby.is_empty():
		await Net.request("lobby.leave")
		Game.lobby = {}

static func create_room(name: String, password: String, config: Dictionary) -> Dictionary:
	await leave_room()
	var res: Dictionary = await Net.request("lobby.create", {"name": name, "password": password, "config": config})
	if res.ok and res.data.get("lobby") is Dictionary:
		Game.lobby = res.data.lobby
	return res

static func join_room(code: String, password := "") -> Dictionary:
	await leave_room()
	var res: Dictionary = await Net.request("lobby.join", {"code": code.strip_edges().to_upper(), "password": password})
	if res.ok and res.data.get("lobby") is Dictionary:
		Game.lobby = res.data.lobby
	return res

## Entra na sala aberta mais cheia, ou abre uma se não houver.
static func quick_join() -> Dictionary:
	await leave_room()
	var res: Dictionary = await Net.request("lobby.quick")
	if res.ok and res.data.get("lobby") is Dictionary:
		Game.lobby = res.data.lobby
	return res

static func open_game(game_id: String) -> void:
	if game_id != Game.game_id:
		Game.reset_match()
	Game.game_id = game_id
	UI.go(WORLD)

static func me_in_lobby() -> Dictionary:
	for m in Game.lobby.get("members", []):
		if m.get("userId") != null and str(m.userId) == str(Net.user.get("id", "")):
			return m
	return {}

static func is_host() -> bool:
	return str(Game.lobby.get("hostId", "-")) == str(Net.user.get("id", "")) or bool(me_in_lobby().get("isHost", false))
