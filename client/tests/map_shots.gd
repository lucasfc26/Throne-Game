extends Node
## Capturas do mapa e dos paineis com um estado real do motor.
## Uso: ... res://tests/map_shots.tscn -- --fixture=medium|large|real --shots=z1,z2,kingdom,...
var world: Node
var data := {}

func _ready() -> void:
	if Settings.arg("shots") == "check":
		for dir in ["scripts/map", "scripts/panels", "scenes/world_map", "scenes/kingdom"]:
			for f in DirAccess.get_files_at("res://" + dir):
				if f.ends_with(".gd"):
					load("res://%s/%s" % [dir, f])
		get_tree().quit()
		return
	var which: String = Settings.arg("fixture")
	if which == "":
		which = "medium"
	if which == "real":
		for k in ["view", "map", "report"]:
			data[k] = JSON.parse_string(FileAccess.get_file_as_string("res://data/fixtures/%s.json" % k))
	else:
		data = JSON.parse_string(FileAccess.get_file_as_string("res://tests/map_fixture_%s.json" % which))
	Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	Game.map = data.map
	Game.view = data.view
	if Settings.arg("weather") != "":
		Game.view.weather = Settings.arg("weather")
	Game.phase = {"phase": "planning", "round": Game.view.round, "remainingMs": 95000, "confirmed": ["k1"], "online": ["k0", "k1", "k2"]}
	Game._deadline_ms = Time.get_ticks_msec() + 95000
	var t0 := Time.get_ticks_msec()
	world = (load("res://scenes/world_map/world_map.tscn") as PackedScene).instantiate()
	world.request_override = _answer
	add_child(world)
	print("montagem ms: ", Time.get_ticks_msec() - t0)
	world._push_news(data.report)
	await _frames(20)
	for shot in Settings.arg("shots").split(","):
		await _shot(shot)
	get_tree().quit()

func _answer(type: String, d: Dictionary) -> Dictionary:
	await get_tree().process_frame
	match type:
		"preview.march":
			var p: Variant = data.get("preview")
			return {"ok": true, "data": p if p is Dictionary else {"ok": false, "error": "Sem prévia."}, "code": "", "message": ""}
		"battle.list":
			return {"ok": true, "data": {"battles": data.report.battles}, "code": "", "message": ""}
		"report.get":
			return {"ok": true, "data": data.report, "code": "", "message": ""}
		"battle.get":
			return {"ok": true, "data": JSON.parse_string(FileAccess.get_file_as_string("res://data/fixtures/battle_siege.json")), "code": "", "message": ""}
	print("pedido ", type, " ", JSON.stringify(d))
	return {"ok": true, "data": {}, "code": "", "message": ""}

func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame

func _save(id: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("res://../.tools/preview/map_%s.png" % id)
	print("foto ", id)

func _own_territory() -> int:
	return int(Game.me().capitalId)

func _foreign() -> int:
	for t in Game.view.territories:
		if t.vis != "unknown" and t.ownerId != null and t.ownerId != Game.me().id:
			return int(t.id)
	return -1

func _shot(id: String) -> void:
	var mv: Node = world.map_view
	match id:
		"":
			return
		"z1", "z2", "z3":
			mv.set_zoom_level(int(id.right(1)), Vector2(-1, -1), true)
			mv.focus(_own_territory(), true)
		"border":
			mv.set_zoom_level(2, Vector2(-1, -1), true)
			mv.select(_own_territory())
			for a in Game.view.armies:
				if not a.mine:
					mv.focus(int(a.territoryId), true)
			mv._set_hover(_foreign(), "")
		"army_pos":
			mv.set_zoom_level(3, Vector2(-1, -1), true)
			for a in Game.view.armies:
				if a.mine:
					mv.focus(int(a.territoryId), true)
		"own", "own_build", "own_troops", "own_defense":
			world.open_territory(_own_territory(), {"own": "overview", "own_build": "build", "own_troops": "troops", "own_defense": "defense"}[id])
		"guide_welcome", "guide_resources", "guide_build", "guide_recruit", "guide_march", "guide_confirm", "guide_goal":
			Game.view.orders = []
			Game.view.armies = Game.view.armies.filter(func(a: Dictionary) -> bool: return not a.mine)
			var free := Game.territory(int(Game.territory(int(Game.me().capitalId)).neighbors[0]))
			free.ownerId = null
			free.vis = "visible"
			Game.view.confirmed = false
			world.start_guide()
			for i in world.guide.STEPS.size():
				if "guide_" + world.guide.STEPS[i].id == id:
					world.guide.go(i)
			if world.guide.current() in ["build", "recruit", "march"]:
				world.guide.show_me()
			await _frames(30)
		"foreign":
			world.open_territory(_foreign())
		"march":
			world.open_panel("army", {"tab": "march", "from": int(data.preview._from), "to": int(data.preview._to)})
			await _frames(40)
		"generals":
			world.open_panel("army", {"tab": "generals"})
		"proposals", "treaties", "prisoners":
			world.open_panel("diplomacy", {"tab": id})
		"battles":
			world.open_panel("report", {"tab": "battles", "report": data.report})
		"report":
			world.open_panel("report", {"report": data.report})
		"city":
			world.open_city(_own_territory())
			await _frames(60)
		"city_card":
			world.open_city(_own_territory())
			var own: Array = Game.territory(_own_territory()).buildings
			world._city.open_card().show_building("barracks" if own.any(func(b: Dictionary) -> bool: return b.type == "barracks") else "castle")
			await _frames(60)
		"city_other":
			for t in Game.view.territories:
				if t.has("own") and int(t.id) != _own_territory() and t.buildings.size() > 1:
					world.open_city(int(t.id))
					break
			await _frames(60)
		"chat":
			world.toggle_chat()
		"over":
			world._on_game_over({"winnerIds": [Game.me().id], "type": "prestige", "text": "A fama do seu reino correu o mundo e nenhum trono ousa desafiar o seu.", "scores": data.get("scores", [])})
			await get_tree().create_timer(3.0).timeout
		"playback":
			Game.last_report = data.report
			var r: Dictionary = data.report.duplicate()
			r.round = int(Game.view.round) - 1
			Settings._values["battle_autoplay"] = false
			mv.set_zoom_level(2, Vector2(-1, -1), true)
			Game.report_received.emit(r)
			for i in 4:
				await get_tree().create_timer(1.15).timeout
				await _save("playback%d" % (i + 1))
			await get_tree().create_timer(2.5).timeout
		"perf":
			mv.set_zoom_level(1, Vector2(-1, -1), true)
			DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
			Engine.max_fps = 0
			for z in [1, 2, 3]:
				mv.set_zoom_level(z, Vector2(-1, -1), true)
				await _frames(10)
				var t := Time.get_ticks_usec()
				await _frames(200)
				print("zoom ", z, " fps ", 200.0e6 / (Time.get_ticks_usec() - t), " draw calls ", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
			var t1 := Time.get_ticks_usec()
			world._on_view()
			print("on_view ms ", (Time.get_ticks_usec() - t1) / 1000.0)
			return
		"hover":
			mv._hover(Vector2(600, 250))
		"close":
			world.close_all()
			return
		_:
			if world.PANELS.has(id):
				world.open_panel(id)
	await _frames(25)
	await _save(Settings.arg("prefix") + id)
	if id not in ["z1", "z2", "z3", "border", "army_pos", "hover"]:
		world.close_all()
		if world._chat != null and world._chat.visible:
			world.toggle_chat()
		await _frames(2)
