extends Control
## Fluxo real contra um servidor. Dois processos:
##   --role=host   entra como convidado, cria a sala, ajusta tudo e inicia quando o outro jogador confirma
##   --role=guest  entra pela lista de salas, confirma e aguarda o inicio
## Uso: -- --profile=shellA --server=http://127.0.0.1:8791 --role=host
class Driver extends Node:
	var role := "host"
	var failures := 0

	func scene() -> Node:
		return get_tree().current_scene

	func check(what: String, ok: bool) -> void:
		if not ok:
			failures += 1
		print("[%s] %s %s" % [role, "ok   " if ok else "FALHA", what])

	func until(cond: Callable, limit := 12.0) -> bool:
		var t := Time.get_ticks_msec()
		while not cond.call():
			if Time.get_ticks_msec() - t > limit * 1000.0:
				return false
			await get_tree().process_frame
		return true

	func wait(s: float) -> void:
		await get_tree().create_timer(s).timeout

	func shot(id: String) -> void:
		await wait(0.5)
		get_viewport().get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../.tools/preview/shell_flow_%s_%s.png" % [role, id]))

	func in_scene(part: String) -> bool:
		return await until(func() -> bool: return scene() != null and part in scene().scene_file_path)

	func find(type: String, node: Node = null) -> Array:
		return (node if node else UI).find_children("*", type, true, false)

	func press(text: String, node: Node = null) -> bool:
		for b: Button in find("Button", node):
			if b.text == text and b.is_visible_in_tree() and not b.disabled:
				b.pressed.emit()
				return true
		return false

	func run() -> void:
		role = Settings.arg("role")
		Settings._values["session_token"] = ""
		UI.go("res://scenes/main_menu/main_menu.tscn")
		check("menu aberto", await in_scene("main_menu"))
		await wait(1.0)
		press("Entrar", scene())
		await wait(0.4)
		var fields := find("LineEdit")
		fields[0].text = "Lucas" if role == "host" else "Marina"
		press("Testar")
		await wait(0.8)
		await shot("login")
		if role == "solo":
			for m in find("HBoxContainer").filter(func(n: Node) -> bool: return n.has_method("_pick")):
				m._pick("register")
			var pass_text := "teste-%d" % randi()
			fields[0].text = "Conta%d" % (randi() % 100000)
			fields[1].text = pass_text
			fields[2].text = pass_text + "x"
			press("Criar conta", UI._modals[0].find_child("LoginPanel", true, false))
			UI._modals[0].find_children("*", "VBoxContainer", true, false).filter(func(n: Node) -> bool: return n.has_method("_send"))[0]._send()
			await shot("register")
			check("senhas diferentes barradas", not Net.is_ready)
			fields[2].text = pass_text
			UI._modals[0].find_children("*", "VBoxContainer", true, false).filter(func(n: Node) -> bool: return n.has_method("_send"))[0]._send()
		else:
			press("Entrar no reino")
		check("sessao aberta", await until(func() -> bool: return Net.is_ready))
		check("catalogo recebido", not Game.catalog.is_empty())
		await wait(0.6)
		if role == "host":
			await host()
		elif role == "solo":
			await solo()
		else:
			await guest()
		print("[%s] falhas: %d" % [role, failures])
		Net.close()
		get_tree().quit(failures)

	func host() -> void:
		press("Criar partida", scene())
		check("tela de criacao", await in_scene("create_match"))
		await wait(0.5)
		var form: Node = scene().form
		form._ask_save()
		await wait(0.3)
		find("LineEdit")[0].text = "Teste do shell"
		press("Salvar")
		check("configuracao salva", await until(func() -> bool: return form._saved.size() > 0))
		form._delete_saved(str(form._saved[0].id) if form._saved.size() > 0 else "x")
		check("configuracao excluida", await until(func() -> bool: return form._saved.is_empty()))
		press("Abrir a sala", scene())
		check("sala aberta", await in_scene("lobby_room"))
		await wait(0.5)
		var room := scene()
		check("inicio bloqueado sozinho", room._start.disabled and room._hint.text != "")
		await shot("room_alone")
		press("Normal", room)
		check("bot entrou", await until(func() -> bool: return Game.lobby.members.size() == 2))
		check("jogador entrou", await until(func() -> bool: return Game.lobby.members.size() == 3, 60.0))
		room._name.text = "Avalon"
		room._send_identity({"color": "purple", "emblem": "dragon"})
		check("brasao alterado", await until(func() -> bool:
			var me: Dictionary = room.Session.me_in_lobby()
			return me.kingdomName == "Avalon" and me.color == "purple" and me.emblem == "dragon"))
		var chat: Control = room.find_child("ChatPanel", true, false)
		chat._entry.text = "Saudações, Marina!"
		chat.send()
		check("mensagem na conversa", await until(func() -> bool: return Game.chat.any(func(m: Dictionary) -> bool: return m.text == "Saudações, Marina!")))
		room._edit_rules()
		await wait(0.4)
		var modal_form: Node = UI._modals[0].find_children("*", "HBoxContainer", true, false).filter(func(n: Node) -> bool: return n.has_method("set_config"))[0]
		modal_form._put("rounds", 25)
		press("Aplicar regras")
		check("regras alteradas", await until(func() -> bool: return int(Game.lobby.config.rounds) == 25))
		check("jogador pronto", await until(func() -> bool: return room.Session.me_in_lobby() != {} and not room._start.disabled, 40.0))
		await shot("room_ready")
		Net._ws.close()
		check("reconexao automatica", await until(func() -> bool: return not Net.is_ready) and await until(func() -> bool: return Net.is_ready, 20.0))
		await wait(1.0)
		check("sala mantida", scene() == room and not Game.lobby.is_empty())
		if room._start.disabled:
			print("[host] aviso: ", room._hint.text)
		press("Começar a partida", room)
		check("partida iniciada", await until(func() -> bool: return Game.game_id != "", 20.0))
		await in_scene("world_map")
		await wait(3.0)
		await shot("world")

	func solo() -> void:
		# sala com senha: codigo certo, senha errada
		var Session: GDScript = load("res://scripts/ui/session.gd")
		var made: Dictionary = await Session.create_room("Sala fechada", "segredo", load("res://scripts/ui/match_config_form.gd").preset_config("era"))
		check("sala com senha criada", made.ok and Game.lobby.hasPassword)
		await Session.leave_room()
		check("saiu da sala", Game.lobby.is_empty())
		press("Entrar em partida", scene())
		await wait(0.3)
		find("LineEdit")[0].text = "ZZZZZZ"
		press("Entrar na sala")
		await wait(0.6)
		await shot("bad_code")
		check("codigo inexistente recusado", Game.lobby.is_empty() and UI.has_modal())
		UI.close_modal()
		press("Jogar", scene())
		check("partida rapida abre a sala", await in_scene("lobby_room"))
		await wait(0.6)
		check("tres bots prontos", Game.lobby.members.size() == 4 and not scene()._start.disabled)
		await shot("quick")
		scene()._kick(Game.lobby.members[3])
		check("bot removido", await until(func() -> bool: return Game.lobby.members.size() == 3))
		scene().go_back()
		await wait(0.4)
		await shot("leave")
		press("Confirmar")
		check("volta ao menu", await in_scene("main_menu"))
		await wait(1.0)
		press("Jogar", scene())
		await in_scene("lobby_room")
		await wait(0.5)
		press("Começar a partida", scene())
		check("partida iniciada", await until(func() -> bool: return Game.game_id != "", 20.0) and await in_scene("world_map"))
		await wait(1.5)
		# a mesma conta abre em outro lugar
		var other := WebSocketPeer.new()
		other.connect_to_url(Net.base_url().replace("http", "ws") + "/ws")
		var sent := false
		var t := Time.get_ticks_msec()
		var lost := [false]
		Net.session_lost.connect(func(_r: String) -> void: lost[0] = true)
		while not lost[0] and Time.get_ticks_msec() - t < 8000:
			other.poll()
			if other.get_ready_state() == WebSocketPeer.STATE_OPEN and not sent:
				sent = true
				other.send_text(JSON.stringify({"id": "1", "seq": 1, "t": "auth", "d": {"token": Settings.get_value("session_token")}}))
			await get_tree().process_frame
		check("sessao substituida avisada", lost[0])
		await shot("session_lost")
		other.close()
		press("Voltar ao menu")
		check("menu apos perder a sessao", await in_scene("main_menu"))
		await wait(1.2)
		check("nao reconecta sozinho", not Net.is_ready)
		press("Jogar", scene())
		check("retoma com o token guardado", await until(func() -> bool: return Net.is_ready))

	func guest() -> void:
		press("Multiplayer", scene())
		check("lista de salas", await in_scene("lobby_browser"))
		check("sala visivel", await until(func() -> bool: return scene()._items.size() > 0, 40.0))
		await shot("browser")
		press("Entrar", scene())
		check("entrou na sala", await in_scene("lobby_room"))
		await wait(2.5)
		press("Estou pronto", scene())
		check("pronto confirmado", await until(func() -> bool: return bool(scene().Session.me_in_lobby().get("ready", false))))
		# mudar as regras pode zerar o 'pronto'
		var t := Time.get_ticks_msec()
		while Game.game_id == "" and Time.get_ticks_msec() - t < 50000:
			if scene() and "lobby_room" in scene().scene_file_path:
				press("Estou pronto", scene())
			await wait(1.0)
		check("partida iniciada", Game.game_id != "")
		await in_scene("world_map")
		await wait(2.0)
		UI.go("res://scenes/main_menu/main_menu.tscn")
		await in_scene("main_menu")
		await wait(2.5)
		check("botao Continuar", scene()._continue.visible)
		await shot("continue")

func _ready() -> void:
	var d := Driver.new()
	get_tree().root.add_child.call_deferred(d)
	d.run.call_deferred()
