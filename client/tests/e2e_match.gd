extends Control
## Uma partida inteira entre dois processos, dirigida pelas telas reais. Orquestrado por tools/e2e.mjs.
##   --role=host|guest  --quit-round=N (encerra o processo no meio)  --resume (volta com o token guardado)
class Driver extends Node:
	const Session := preload("res://scripts/ui/session.gd")
	var role := "host"
	var failures := 0
	var shots := 0
	var done := {"build": {}, "recruit": {}, "battles": 0, "marched": false}

	func scene() -> Node:
		return get_tree().current_scene

	func say(text: String) -> void:
		print("[%s] %s" % [role, text])

	func check(what: String, ok: bool) -> void:
		if not ok:
			failures += 1
		say(("ok    " if ok else "FALHA ") + what)

	func until(cond: Callable, limit := 20.0) -> bool:
		var t := Time.get_ticks_msec()
		while not cond.call():
			if Time.get_ticks_msec() - t > limit * 1000.0:
				return false
			await get_tree().process_frame
		return true

	func wait(s: float) -> void:
		await get_tree().create_timer(s).timeout

	func shot(id: String) -> void:
		await get_tree().process_frame
		get_viewport().get_texture().get_image().save_png(ProjectSettings.globalize_path("res://").path_join("../.tools/preview/e2e_%s_%s.png" % [role, id]) if OS.has_feature("editor") else OS.get_executable_path().get_base_dir().path_join("e2e_%s_%s.png" % [role, id]))

	func in_scene(part: String) -> bool:
		return await until(func() -> bool: return scene() != null and part in scene().scene_file_path)

	func press(text: String, node: Node) -> bool:
		for b: Button in node.find_children("*", "Button", true, false):
			if b.text == text and b.is_visible_in_tree() and not b.disabled:
				b.pressed.emit()
				return true
		return false

	func run() -> void:
		role = Settings.arg("role")
		if Settings.arg("resume") == "":
			Settings.set_value("session_token", "")
			Settings.set_value("guide_done", false)
			check("entra com a conta da loja", (await Session.enter_masel()).ok and Net.user.name == ("Lucas" if role == "host" else "Marina"))
			if role == "host":
				await host_room()
			else:
				await guest_room()
		else:
			check("retoma a sessao guardada", (await Session.resume()).ok)
			check("a partida continua no servidor", Game.game_id != "")
			Session.open_game(Game.game_id)
		check("mapa da partida aberto", await in_scene("world_map") and await until(func() -> bool: return not Game.view.is_empty() and not Game.map.is_empty()))
		if Settings.arg("resume") != "":
			check("reino preservado", Game.view.territories.any(func(t: Dictionary) -> bool: return t.has("own")) and int(Game.view.round) >= int(Settings.arg("resume")))
		await play()
		say("falhas: %d" % failures)
		Net.close()
		get_tree().quit(1 if failures else 0)

	func host_room() -> void:
		var config: Dictionary = load("res://scripts/ui/match_config_form.gd").preset_config("quick")
		config.merge({"maxPlayers": 2, "rounds": 9, "planningSeconds": 60, "fog": false, "pace": 3, "neutrals": "weak", "eventFrequency": "off", "seed": "e2e"}, true)
		config.preset = "custom"
		for k in ["territorial", "prestige", "wonder"]:
			config.victory[k] = false
		check("sala criada", (await Session.create_room("Partida de teste", "muralha", config)).ok)
		UI.go("res://scenes/lobby/lobby_room.tscn")
		await in_scene("lobby_room")
		check("segundo jogador pronto", await until(func() -> bool: return Game.lobby.members.size() == 2 and not scene()._start.disabled, 60.0))
		await shot("lobby")
		press("Começar a partida", scene())

	func guest_room() -> void:
		UI.go(Session.BROWSER)
		await in_scene("lobby_browser")
		check("sala aparece na lista", await until(func() -> bool: return scene()._items.any(func(it: Dictionary) -> bool: return it.name == "Partida de teste" and it.hasPassword), 40.0))
		check("botao de entrar", press("Entrar", scene()))
		await wait(0.4)
		(UI.find_children("*", "LineEdit", true, false)[0] as LineEdit).text = "muralha"
		check("senha da sala", press("Entrar", UI))
		check("entrou na sala pela lista", await in_scene("lobby_room"))
		await wait(0.5)
		check("botao de pronto", press("Estou pronto", scene()))

	func play() -> void:
		var last := 0
		if Settings.arg("resume") == "":
			check("conselho aparece na primeira partida", await until(func() -> bool: return scene().guide != null and scene().guide.current() == "welcome", 8.0))
			await wait(0.3)
			await shot("guide")
			check("comecar as licoes", press("Vamos lá", scene().guide))
			check("licao do tesouro", scene().guide.current() == "resources" and press("Entendi", scene().guide))
		var limit := Time.get_ticks_msec() + 200000
		while Game.outcome.is_empty() and Time.get_ticks_msec() < limit:
			if scene() == null or not "world_map" in scene().scene_file_path:
				await wait(0.2)
				continue
			if scene()._battle != null:
				await watch()
				continue
			var ready_to_plan: bool = Net.is_ready and not scene()._reporting and not Game.view.is_empty() and str(Game.phase.get("phase", "")) == "planning" and int(Game.view.round) > last
			if ready_to_plan:
				last = int(Game.view.round)
				if Settings.arg("quit-round") != "" and last >= int(Settings.arg("quit-round")):
					say("encerrando de proposito na rodada %d" % last)
					get_tree().quit(77)
					await wait(5.0)
				await plan_round(last)
			await wait(0.1)
		check("partida terminou", not Game.outcome.is_empty())
		await until(func() -> bool: return scene()._battle == null and not scene()._reporting, 8.0)
		while scene()._battle != null:
			await watch()
		await wait(1.5)
		await shot("game_over")
		say("resultado: %s" % Game.outcome.get("text", ""))
		if role == "host":
			check("tres construcoes diferentes", done.build.size() >= 3)
			check("tres tipos de tropa", done.recruit.size() >= 3)
			check("exercito marchou contra o rival", done.marched)
		check("assistiu a batalhas", done.battles > 0)

	func capital() -> Dictionary:
		return Game.territory(int(Game.me().capitalId))

	func order(o: Dictionary) -> bool:
		var res := await Game.submit_order(o)
		if not res.ok:
			say("recusada %s: %s" % [o.type, res.message])
		return res.ok

	func plan_round(n: int) -> void:
		var home := capital()
		if not home.has("own"):
			scene().hud.confirm_turn()
			return
		var before := int(Game.me().resources.gold)
		var built := 0
		for id in ["quarry", "market", "workshop", "sawmill", "archery_range", "farm", "tavern"]:
			for o: Dictionary in home.own.buildOptions:
				if o.building == id and o.available and int(o.nextLevel) == 1 and built < 2 and await order({"type": "build", "territoryId": int(home.id), "building": id}):
					done.build[id] = true
					built += 1
			home = capital()
		for unit in ["ram", "infantry", "spearman", "archer", "light_cavalry", "militia"]:
			for o: Dictionary in capital().own.recruitOptions:
				if o.unit == unit and o.available and int(o.max) > 0 and await order({"type": "recruit", "territoryId": int(home.id), "unit": unit, "count": clampi(int(o.max) / 3, 1, 40)}):
					done.recruit[unit] = true
			await wait(0.05)
		if role == "host" and n >= 3:
			await attack(home)
		if n == 1:
			await shot("round1")
			var rival := ""
			for k: Dictionary in Game.view.kingdoms:
				if k.relation != "self":
					rival = str(k.id)
			check("ordens do rival nao aparecem", Game.view.orders.all(func(o: Dictionary) -> bool: return not JSON.stringify(o).contains(rival)))
		if n == 4 and role == "guest":
			scene().open_territory(int(home.id), "troops")
			await wait(0.4)
			await shot("troops")
		if n == 1:
			check("licoes de obra e tropa concluidas por ordens reais", await until(func() -> bool: return scene().guide != null and scene().guide.current() in ["march", "confirm"], 4.0))
		if n == 2 and scene().guide != null:
			check("conselho segue para o relatorio", await until(func() -> bool: return scene().guide.current() == "report", 4.0))
			await shot("guide_report")
			scene().guide.finish()
		say("rodada %d ouro %d ordens %d exercito %d" % [n, before, Game.view.orders.size(), int(Game.me().armySize)])
		# um clique so: se o servidor cair agora, reenviar e trabalho do jogo
		if not bool(Game.view.confirmed) and int(Game.view.round) == n and str(Game.phase.get("phase", "")) == "planning":
			var t := Time.get_ticks_msec()
			scene().hud.confirm_turn()
			check("confirmacao da rodada %d aceita" % n, await until(func() -> bool: return bool(Game.view.confirmed) or int(Game.view.round) > n, 25.0))
			if Time.get_ticks_msec() - t > 1500:
				say("confirmacao reenviada depois da queda, em %.1f s" % ((Time.get_ticks_msec() - t) / 1000.0))

	func attack(home: Dictionary) -> void:
		var target := -1
		for t: Dictionary in Game.view.territories:
			if t.capitalOf != null and t.capitalOf != Game.me().id:
				target = int(t.id)
		var units := {}
		for u: String in home.garrison:
			var c := int(home.garrison[u])
			units[u] = c if u == "ram" else int(c * 0.85)
			if units[u] <= 0:
				units.erase(u)
		var o := {"type": "march", "fromTerritoryId": int(home.id), "toTerritoryId": target, "units": units, "mode": "attack", "strategy": "assault", "onConquest": "annex", "provisions": 50}
		if target < 0 or units.is_empty() or Game.view.armies.any(func(a: Dictionary) -> bool: return a.mine):
			return
		var p := await Net.request("preview.march", {"order": o})
		if p.ok and p.data.get("ok", false) and await order(o):
			done.marched = true
			say("marcha sobre a capital rival: %d rodadas, chance %s" % [int(p.data.rounds), str(p.data.estimate.chance) if p.data.estimate != null else "?"])
		else:
			say("previsao: %s" % str(p.data.get("error", p.message)))

	func watch() -> void:
		var b: Control = scene()._battle
		done.battles += 1
		if shots < 2:
			shots += 1
			for i in 4:
				await wait(1.6)
				if is_instance_valid(b) and not b.is_queued_for_deletion():
					b.seek(lerpf(b.t_start(), b.t_end(), [0.2, 0.45, 0.7, 0.99][i]))
					await wait(0.4)
					await shot("battle%d_%d" % [shots, i])
		else:
			await wait(0.5)
		if is_instance_valid(b):
			b.close()
		await until(func() -> bool: return scene()._battle != b, 5.0)

func _ready() -> void:
	var d := Driver.new()
	get_tree().root.add_child.call_deferred(d)
	d.run.call_deferred()
