extends Node
## Transporte: HTTP para autenticar e WebSocket para todo o resto (ver shared/src/protocol.ts).
signal push(type: String, data: Dictionary)
signal connected
signal disconnected
signal reconnecting(attempt: int)
signal session_lost(reason: String, code: String)

const REQUEST_TIMEOUT := 12.0
const CLOSE_REPLACED := 4001
## Igual a PROTOCOL_VERSION em shared/src/protocol.ts.
const PROTOCOL := 2
const UNREACHABLE := "Não foi possível alcançar o servidor. Verifique sua internet e tente de novo."
const DOWN := "O servidor do THRONE está fora do ar. Tente de novo em alguns minutos."
var protocol := PROTOCOL
var user := {}
var is_ready := false
var latency_ms := 0
var _ws: WebSocketPeer
var _seq := 0
var _next_id := 0
var _pending := {}
var _token := ""
var _want := false
var _attempt := 0
var _retry_at := 0.0
var _ping_at := 0.0

## Resultado de toda requisicao: { ok: bool, data: Dictionary, code: String, message: String }
static func fail(code: String, message: String) -> Dictionary:
	return {"ok": false, "data": {}, "code": code, "message": message}

func http_auth(action: String, body: Dictionary) -> Dictionary:
	var req := HTTPRequest.new()
	req.timeout = REQUEST_TIMEOUT
	add_child(req)
	var err := req.request(base_url() + "/auth/" + action, ["Content-Type: application/json"], HTTPClient.METHOD_POST, JSON.stringify(body))
	if err != OK:
		req.queue_free()
		return fail("OFFLINE", UNREACHABLE)
	var res: Array = await req.request_completed
	req.queue_free()
	if res[0] != HTTPRequest.RESULT_SUCCESS:
		return fail("OFFLINE", UNREACHABLE)
	if res[1] in [502, 503, 504]: # o site responde, mas o servidor do jogo está parado
		return fail("OFFLINE", DOWN)
	var data: Variant = JSON.parse_string((res[3] as PackedByteArray).get_string_from_utf8())
	if not data is Dictionary:
		return fail("INTERNAL", "Resposta inválida do servidor.")
	if res[1] >= 400:
		return fail(str(data.get("code", res[1])), str(data.get("message", "Falha na autenticação.")))
	return {"ok": true, "data": data, "code": "", "message": ""}

func base_url() -> String:
	return Settings.server_url()

## Abre o WebSocket e autentica. Aguarde: retorna o resultado do 'auth' (catalogo incluso).
func open(token: String) -> Dictionary:
	_token = token
	_want = true
	_attempt = 0
	return await _connect_socket()

func close() -> void:
	_want = false
	is_ready = false
	_token = ""
	if _ws:
		_ws.close()

func _connect_socket() -> Dictionary:
	_ws = WebSocketPeer.new()
	_ws.inbound_buffer_size = 8 * 1024 * 1024
	_ws.max_queued_packets = 4096
	_seq = 0
	var err := _ws.connect_to_url("ws" + base_url().trim_prefix("http") + "/ws")
	if err != OK:
		return fail("OFFLINE", UNREACHABLE)
	var started := Time.get_ticks_msec()
	while _ws.get_ready_state() == WebSocketPeer.STATE_CONNECTING:
		if Time.get_ticks_msec() - started > REQUEST_TIMEOUT * 1000.0:
			return fail("OFFLINE", UNREACHABLE)
		await get_tree().process_frame
	if _ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
		return fail("OFFLINE", DOWN)
	var res := await request("auth", {"token": _token, "protocol": protocol})
	if res.code == "BAD_MESSAGE": # servidor anterior ao controle de versão
		res = fail("VERSION", "O servidor ainda está sendo atualizado para esta versão do jogo. Tente de novo em alguns minutos.")
	if res.ok:
		user = res.data.get("user", {})
		is_ready = true
		_attempt = 0
		Game.on_auth(res.data)
		connected.emit()
	elif res.code in ["UNAUTHENTICATED", "VERSION"]: # insistir não resolve
		_want = false
		session_lost.emit(res.message, res.code)
	elif _want and _ws:
		_ws.close() # falha transitoria: _on_closed agenda outra tentativa
	return res

## Espera a sessao voltar depois de uma queda. false = desistiu (prazo, sessao perdida ou saida do jogador).
func back_online(seconds: float) -> bool:
	var limit := Time.get_ticks_msec() + int(seconds * 1000.0)
	while not is_ready and _want and Time.get_ticks_msec() < limit:
		await get_tree().process_frame
	return is_ready

func request(type: String, data := {}) -> Dictionary:
	if _ws == null or _ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
		return fail("OFFLINE", "Sem conexão com o servidor.")
	_next_id += 1
	_seq += 1
	var id := str(_next_id)
	var box := {"done": false, "res": {}, "at": Time.get_ticks_msec()}
	_pending[id] = box
	_ws.send_text(JSON.stringify({"id": id, "seq": _seq, "t": type, "d": data}))
	while not box.done:
		await get_tree().process_frame
	return box.res

func _process(_delta: float) -> void:
	if _ws == null:
		return
	_ws.poll()
	while _ws.get_available_packet_count() > 0:
		_receive(_ws.get_packet().get_string_from_utf8())
	var now := Time.get_ticks_msec()
	for id in _pending.keys():
		if now - _pending[id].at > REQUEST_TIMEOUT * 1000.0:
			_finish(id, fail("TIMEOUT", "O servidor não respondeu a tempo."))
	if _ws.get_ready_state() == WebSocketPeer.STATE_CLOSED:
		_on_closed()
	elif is_ready and now / 1000.0 > _ping_at:
		_ping_at = now / 1000.0 + 10.0
		_ping()

func _ping() -> void:
	var t := Time.get_ticks_msec()
	var res := await request("ping")
	if res.ok:
		latency_ms = Time.get_ticks_msec() - t

func _receive(text: String) -> void:
	var msg: Variant = JSON.parse_string(text)
	if not msg is Dictionary:
		return
	var data: Dictionary = msg.get("d", {}) if msg.get("d") is Dictionary else {}
	if msg.has("re") and msg.re != null:
		if msg.t == "error":
			_finish(str(msg.re), fail(str(data.get("code", "")), str(data.get("message", "Erro."))))
		else:
			_finish(str(msg.re), {"ok": true, "data": data, "code": "", "message": ""})
		return
	if msg.t == "session.replaced":
		_replaced()
	Game.on_push(str(msg.t), data)
	push.emit(str(msg.t), data)

func _replaced() -> void:
	if _want:
		_want = false
		session_lost.emit("Sua conta conectou em outro lugar.", "REPLACED")

func _finish(id: String, res: Dictionary) -> void:
	if _pending.has(id):
		_pending[id].res = res
		_pending[id].done = true
		_pending.erase(id)

func _on_closed() -> void:
	for id in _pending.keys():
		_finish(id, fail("OFFLINE", "Conexão perdida."))
	# o fechamento pode descartar o aviso 'session.replaced' ainda na fila: o codigo 4001 diz o mesmo
	if _ws.get_close_code() == CLOSE_REPLACED:
		_replaced()
	if is_ready:
		is_ready = false
		disconnected.emit()
		_retry_at = 0.0
	if not _want or _attempt < 0:
		return
	var now := Time.get_ticks_msec() / 1000.0
	if now < _retry_at:
		return
	_attempt += 1
	_retry_at = now + minf(1.0 * pow(1.6, _attempt), 12.0)
	reconnecting.emit(_attempt)
	_ws = null
	await _connect_socket()
