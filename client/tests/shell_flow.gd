extends Control
## As telas de salas contra um servidor real, um processo por papel. Orquestrado por tools/e2e.mjs --screens.
##   --role=host     cria a sala com senha, ajusta tudo e inicia quando o outro jogador confirma
##   --role=guest    entra pela lista, erra e acerta a senha, joga, sai e volta para a partida pela lista
##   --role=solo     codigo errado, entrada rapida, treino, conta aberta em outro lugar e versao diferente
##   --role=outside  jogo aberto fora da loja; --role=offline e --role=down: servidor inalcancavel e parado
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
		if role == "outside":
			await outside()
			finish()
			return
		UI.go("res://scenes/main_menu/main_menu.tscn")
		check("menu aberto", await in_scene("main_menu"))
		if role in ["offline", "down"]:
			await unreachable(Net.UNREACHABLE if role == "offline" else Net.DOWN)
			finish()
			return
		check("entra sozinho com a conta da loja", await until(func() -> bool: return Net.is_ready) and not Net.user.guest)
		check("catalogo recebido", not Game.catalog.is_empty())
		await wait(1.2)
		check("sem opcao de trocar de conta", not has_button("Trocar", scene()))
		await call(role)
		finish()

	func finish() -> void:
		print("[%s] falhas: %d" % [role, failures])
		Net.close()
		get_tree().quit(failures)

	func has_button(text: String, node: Node) -> bool:
		return find("Button", node).any(func(b: Button) -> bool: return b.text == text and b.is_visible_in_tree())

	func said(text: String) -> bool:
		return find("Label").any(func(l: Label) -> bool: return text in l.text and l.is_visible_in_tree())

	func row(name: String) -> Dictionary:
		for it: Dictionary in scene()._items:
			if it.name == name:
				return it
		return {}

	func outside() -> void:
		UI.go("res://scenes/main_menu/main_menu.tscn")
		check("menu aberto", await in_scene("main_menu"))
		await wait(1.0)
		press("Jogar", scene())
		await wait(0.4)
		(find("LineEdit")[0] as LineEdit).text = "Visitante"
		press("Entrar no reino")
		check("servidor exige a loja", await until(func() -> bool: return said("Entre pela MaselCorp Games.")))
		check("nao ha campo de endereco", find("LineEdit").size() == 3 and not has_button("Testar", UI))
		await shot("login")

	func unreachable(message: String) -> void:
		check("aviso claro", await until(func() -> bool: return said(message), 20.0))
		await shot("notice")
		press("Jogar", scene())
		check("aviso se repete e o jogo fica no menu", await until(func() -> bool: return said(message)) and "main_menu" in scene().scene_file_path)
		scene()._on_settings()
		await wait(0.5)
		check("configuracoes sem endereco", find("LineEdit").is_empty() and said("Sem conexão com o servidor."))
		await shot("settings")

	func host() -> void:
		press("Jogar", scene())
		check("Jogar abre a lista", await in_scene("lobby_browser"))
		press("Criar sala", scene())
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
		scene()._name.text = "Teste do shell"
		scene()._password.text = "muralha"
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
		check("o rival voltou pela lista", await until(func() -> bool: return Game.chat.any(func(m: Dictionary) -> bool: return m.text == "voltei"), 60.0))

	func solo() -> void:
		press("Jogar", scene())
		check("Jogar abre a lista", await in_scene("lobby_browser"))
		await wait(0.5)
		scene()._code.text = "zzzzzz"
		press("Entrar com código", scene())
		check("codigo inexistente explicado", await until(func() -> bool: return said("Sala não encontrada.")))
		await shot("bad_code")
		# sala cheia: fica visivel, com o botao apagado, e nao serve para a entrada rapida
		press("Entrada rápida", scene())
		check("entrada rapida abre uma sala", await in_scene("lobby_room") and str(Game.lobby.name) == "Sala de Helena")
		await wait(0.5)
		scene().go_back()
		await wait(0.4)
		await shot("leave")
		press("Confirmar")
		check("sair da sala volta para a lista", await in_scene("lobby_browser") and Game.lobby.is_empty())
		scene().go_back()
		check("da lista ao menu", await in_scene("main_menu"))
		await wait(1.0)
		press("Treinar contra a máquina", scene())
		check("treino abre a sala", await in_scene("lobby_room"))
		await wait(0.6)
		check("tres bots prontos", Game.lobby.members.size() == 4 and not scene()._start.disabled)
		await shot("training")
		scene()._kick(Game.lobby.members[3])
		check("bot removido", await until(func() -> bool: return Game.lobby.members.size() == 3))
		press("Começar a partida", scene())
		check("partida iniciada", await until(func() -> bool: return Game.game_id != "", 20.0) and await in_scene("world_map"))
		await wait(1.5)
		# a mesma conta abre em outro lugar
		var other := WebSocketPeer.new()
		other.connect_to_url("ws" + Net.base_url().trim_prefix("http") + "/ws")
		var sent := false
		var t := Time.get_ticks_msec()
		var lost := [false]
		Net.session_lost.connect(func(_r: String, _c: String) -> void: lost[0] = true)
		while not lost[0] and Time.get_ticks_msec() - t < 8000:
			other.poll()
			if other.get_ready_state() == WebSocketPeer.STATE_OPEN and not sent:
				sent = true
				other.send_text(JSON.stringify({"id": "1", "seq": 1, "t": "auth", "d": {"token": Settings.get_value("session_token"), "protocol": Net.PROTOCOL}}))
			await get_tree().process_frame
		check("sessao substituida avisada", lost[0])
		await shot("session_lost")
		other.close()
		press("Voltar ao menu")
		check("menu apos perder a sessao", await in_scene("main_menu"))
		await wait(1.2)
		check("nao reconecta sozinho", not Net.is_ready)
		# versao diferente: aviso proprio, sem tentar de novo para sempre
		Net.protocol = Net.PROTOCOL - 1
		press("Jogar", scene())
		check("versao antiga explicada", await until(func() -> bool: return said("Versão diferente") and said("Atualize o jogo")))
		await shot("version")
		press("Voltar ao menu")
		Net.protocol = Net.PROTOCOL
		await wait(1.2)
		# o token da loja dura minutos; a sessao do servidor segue valendo
		print("[solo] token da loja vencido")
		await wait(0.5)
		press("Jogar", scene())
		check("volta a jogar com a sessao do servidor", await until(func() -> bool: return Net.is_ready) and await in_scene("lobby_browser"))

	func guest() -> void:
		press("Jogar", scene())
		check("lista de salas", await in_scene("lobby_browser"))
		check("sala visivel, com cadeado", await until(func() -> bool: return row("Teste do shell").get("hasPassword", false), 40.0))
		await shot("browser")
		scene()._join(row("Teste do shell"))
		await wait(0.4)
		(find("LineEdit")[0] as LineEdit).text = "portão"
		press("Entrar")
		check("senha errada explicada", await until(func() -> bool: return said("Senha da sala incorreta.")))
		await shot("wrong_password")
		(find("LineEdit")[0] as LineEdit).text = "muralha"
		press("Entrar")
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
		scene().leave()
		check("sair da partida volta para a lista", await in_scene("lobby_browser"))
		check("partida continua na lista", await until(func() -> bool: return row("Teste do shell").get("status", "") == "in_game") and row("Teste do shell").mine)
		await shot("browser_in_game")
		scene().go_back()
		await in_scene("main_menu")
		await wait(1.5)
		check("botao Continuar", scene()._continue.visible)
		await shot("continue")
		press("Jogar", scene())
		await in_scene("lobby_browser")
		await until(func() -> bool: return not row("Teste do shell").is_empty())
		check("botao Voltar na lista", press("Voltar", scene()))
		check("de volta a partida", await in_scene("world_map") and await until(func() -> bool: return not Game.view.is_empty()))
		check("avisa o rival", (await Net.request("chat.send", {"channel": "global", "text": "voltei"})).ok)
		await wait(1.0)

func _ready() -> void:
	var d := Driver.new()
	get_tree().root.add_child.call_deferred(d)
	d.run.call_deferred()
