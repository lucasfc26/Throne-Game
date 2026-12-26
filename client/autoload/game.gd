extends Node
## Estado apresentado ao jogador, sempre vindo do servidor. Nenhuma regra de jogo e calculada aqui.
signal catalog_loaded
signal lobby_changed
signal lobby_closed(reason: String)
signal game_started(game_id: String)
signal map_changed
signal view_changed
signal phase_changed
signal report_received(report: Dictionary)
signal game_over(outcome: Dictionary)
signal chat_received(message: Dictionary)

var catalog := {}
var lobby := {}
var game_id := ""
var map := {}
var view := {}
var phase := {}
var last_report := {}
var outcome := {}
var chat: Array[Dictionary] = []
var _deadline_ms := -1
var _index := {}
var _view_count := 0

func on_auth(data: Dictionary) -> void:
	set_catalog(data.get("catalog", {}))
	lobby = data.get("lobby") if data.get("lobby") is Dictionary else {}
	game_id = str(data.get("activeGameId")) if data.get("activeGameId") != null else ""

func set_catalog(data: Dictionary) -> void:
	catalog = data
	_index.clear()
	for group in catalog:
		_index[group] = {}
		for item in catalog[group]:
			_index[group][item.id] = item
	catalog_loaded.emit()

## Definicao estatica: Game.info("units", "archer").name
func info(group: String, id: Variant) -> Dictionary:
	return _index.get(group, {}).get(str(id), {"id": str(id), "name": str(id), "desc": ""})

func reset_match() -> void:
	map = {}; view = {}; phase = {}; last_report = {}; outcome = {}; chat.clear(); game_id = ""; _deadline_ms = -1

func on_push(type: String, data: Dictionary) -> void:
	match type:
		"lobby.state":
			lobby = data.get("lobby", {})
			lobby_changed.emit()
		"lobby.closed":
			lobby = {}
			lobby_closed.emit(str(data.get("reason", "")))
		"game.started":
			reset_match()
			game_id = str(data.gameId)
			game_started.emit(game_id)
		"game.map":
			map = data
			map_changed.emit()
		"game.state":
			view = data
			_view_count += 1
			view_changed.emit()
		"game.phase":
			phase = data
			_deadline_ms = -1 if data.get("remainingMs") == null else Time.get_ticks_msec() + int(data.remainingMs)
			phase_changed.emit()
		"game.report":
			last_report = data
			report_received.emit(data)
		"game.over":
			outcome = data
			game_over.emit(data)
		"chat.message":
			chat.append(data)
			if chat.size() > 200:
				chat.pop_front()
			chat_received.emit(data)

## Segundos restantes na fase; -1 = sem limite
func seconds_left() -> int:
	return -1 if _deadline_ms < 0 else maxi(0, ceili((_deadline_ms - Time.get_ticks_msec()) / 1000.0))

func me() -> Dictionary:
	return view.get("me", {})

func territory(id: int) -> Dictionary:
	for t in view.get("territories", []):
		if int(t.id) == id:
			return t
	return {}

func kingdom(id: Variant) -> Dictionary:
	for k in view.get("kingdoms", []):
		if k.id == id:
			return k
	return {}

func general(id: Variant) -> Dictionary:
	for g in view.get("generals", []):
		if g.id == id:
			return g
	return {}

func color_of(color_id: Variant) -> Color:
	return Color(info("colors", color_id).get("hex", "#8E9194")) if color_id != null else Color("#8E9194")

func submit_order(order: Dictionary) -> Dictionary:
	return await _insist("order.submit", {"clientOrderId": "%s-%d-%d" % [Net.user.get("id", "x"), Time.get_ticks_usec(), randi()], "order": order})

func confirm_turn(on: bool) -> Dictionary:
	return await _insist("turn.confirm", {"confirmed": on, "round": int(view.get("round", 1))})

## Repete, depois da reconexao, um pedido que ficou sem resposta. So para pedidos que o servidor aceita
## receber duas vezes: ordens levam clientOrderId e a confirmacao leva o valor desejado e a rodada.
func _insist(type: String, data: Dictionary) -> Dictionary:
	var moment := [int(view.get("round", 0)), str(view.get("phase", ""))]
	var res := await Net.request(type, data)
	for attempt in 3:
		if res.ok or res.code not in ["OFFLINE", "TIMEOUT"]:
			return res
		if not Net.is_ready:
			var seen := _view_count
			if not await Net.back_online(45.0):
				return res
			var limit := Time.get_ticks_msec() + 5000
			while _view_count == seen and Time.get_ticks_msec() < limit:
				await get_tree().process_frame
		if [int(view.get("round", 0)), str(view.get("phase", ""))] != moment:
			return Net.fail("WRONG_PHASE", "A rodada terminou enquanto a conexão estava fora.")
		res = await Net.request(type, data)
	return res

func cancel_order(order_id: String) -> Dictionary:
	return await Net.request("order.cancel", {"orderId": order_id})

func diplomacy(action: Dictionary) -> Dictionary:
	return await Net.request("dip.action", {"action": action})
