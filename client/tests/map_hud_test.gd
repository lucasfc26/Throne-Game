extends Node
## Clica em todos os botoes do HUD com eventos reais de mouse e depois aperta cada botao de cada painel,
## conferindo que algo muda (pedido ao servidor, painel, texto, camera ou modal). Sai com codigo 1 se algo falhar.
## Uso: ... res://tests/map_hud_test.tscn -- --profile=maptest [--only=kingdom,army]
const LOCAL := "user://map.cfg"
var world: Node
var data := {}
var sent: Array[String] = []
var failures: Array[String] = []
var passed := 0

func _ready() -> void:
	_start.call_deferred()

func _start() -> void:
	# o teste sobrevive a troca de cena para poder conferir "Sair para as salas"
	var tree := get_tree()
	tree.root.mouse_passthrough = true # o mouse fisico disputaria com os cliques simulados
	reparent(tree.root)
	var stage := Node.new()
	tree.root.add_child(stage)
	tree.current_scene = stage
	for k in ["view", "map", "report"]:
		data[k] = JSON.parse_string(FileAccess.get_file_as_string("res://data/fixtures/%s.json" % k))
	Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	Game.map = data.map
	Game.view = data.view
	Game.phase = {"phase": "planning", "round": Game.view.round, "remainingMs": 600000, "confirmed": [], "online": ["k0"]}
	Game._deadline_ms = Time.get_ticks_msec() + 600000
	var had_cfg := FileAccess.file_exists(LOCAL)
	var autoplay: Variant = Settings.get_value("battle_autoplay")
	world = (load("res://scenes/world_map/world_map.tscn") as PackedScene).instantiate()
	world.request_override = _answer
	stage.add_child(world)
	world._push_news(data.report)
	var edge: bool = world.map_view.edge_scroll
	await _frames(20)
	await _test_hud()
	var only: String = Settings.arg("only")
	for id: String in world.PANELS:
		if only == "" or id in only.split(","):
			await _crawl(id, func() -> void: world.open_panel(id, {"report": data.report} if id == "report" else {}), func() -> Node: return world._drawer)
	if only == "" or "territory" in only.split(","):
		var cap := int(Game.me().capitalId)
		for tab in ["overview", "build", "troops", "defense"]:
			await _crawl("territorio/" + tab, func() -> void: world.open_territory(cap, tab), func() -> Node: return world._side)
		await _crawl("territorio alheio", func() -> void: world.open_territory(_foreign()), func() -> Node: return world._side)
	if only == "" or "city" in only.split(","):
		var open_city := func() -> void: world.open_city(int(Game.me().capitalId))
		await _crawl("cidade", open_city, func() -> Node: return world._city)
		await _crawl("cidade/obras", func() -> void:
			open_city.call()
			world._city.open_card().show_menu(), func() -> Node: return world._city._card if world._city else null)
	if only == "" or "guide" in only.split(","):
		await _test_guide()
	world.set_edge_scroll(edge)
	if not had_cfg:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(LOCAL))
	Settings.set_value("battle_autoplay", autoplay)
	if only == "":
		await _test_leave()
	print("RESULTADO: %d botoes reagiram, %d falhas" % [passed, failures.size()])
	for f in failures:
		print("  FALHA ", f)
	tree.quit(0 if failures.is_empty() else 1)

func _answer(type: String, d: Dictionary) -> Dictionary:
	sent.append(type + " " + JSON.stringify(d))
	await get_tree().process_frame
	var out: Dictionary = {}
	match type:
		"battle.list":
			out = {"battles": data.report.battles}
		"report.get":
			out = data.report
		"battle.get":
			out = JSON.parse_string(FileAccess.get_file_as_string("res://data/fixtures/battle_field.json"))
		"preview.march":
			out = {"ok": false, "error": "Sem prévia no teste.", "path": [], "rounds": 0, "foodPerRound": 0, "foodTotal": 0, "speed": 0, "terrain": [], "risks": [], "estimate": null}
	return {"ok": true, "data": out, "code": "", "message": ""}

func _foreign() -> int:
	for t in Game.view.territories:
		if t.vis != "unknown" and t.ownerId != null and t.ownerId != Game.me().id:
			return int(t.id)
	return -1

func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame

func _check(name: String, ok: bool, detail := "") -> void:
	if ok:
		passed += 1
	else:
		failures.append(name + (": " + detail if detail != "" else ""))

## Clique verdadeiro: passa pela janela, entao um painel por cima do botao faz o teste falhar
func _click(c: Control) -> void:
	var at := c.get_global_transform_with_canvas() * (c.size * 0.5)
	var move := InputEventMouseMotion.new()
	move.position = at
	move.global_position = at
	get_viewport().push_input(move, true)
	for down: bool in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = down
		e.position = at
		e.global_position = at
		get_viewport().push_input(e, true)
		await _frames(2)
	await _frames(4)

## Percorre as licoes com cliques reais e ordens simuladas; o conselho nunca pode cobrir um painel aberto.
func _test_guide() -> void:
	world.close_all()
	var kept := [Game.view.orders, Game.view.armies, Game.view.confirmed, Game.view.round, Settings.get_value("guide_done")]
	Game.view.orders = []
	Game.view.armies = Game.view.armies.filter(func(a: Dictionary) -> bool: return not a.mine)
	Game.view.confirmed = false
	# garante um vizinho sem dono para a licao da marcha
	var free := Game.territory(int(Game.territory(int(Game.me().capitalId)).neighbors[0]))
	var was := [free.ownerId, free.vis]
	free.ownerId = null
	free.vis = "visible"
	world.start_guide()
	await _frames(4)
	await _guide_click("Vamos lá")
	_check("licao tesouro", world.guide.current() == "resources")
	await _guide_click("Entendi")
	for lesson: Array in [["build", {"type": "build"}], ["recruit", {"type": "recruit"}], ["march", {"type": "march"}]]:
		_check("licao " + lesson[0], world.guide.current() == lesson[0], world.guide.current())
		await _guide_click("Mostrar")
		await _frames(15)
		_check("mostrar " + lesson[0], world._drawer != null or world._side != null)
		_check("conselho visivel em " + lesson[0], world.guide.visible)
		for p: Control in [world._drawer, world._side]:
			if p != null:
				_check("conselho nao cobre o painel em " + lesson[0], not world.guide.get_global_rect().intersects(p.get_global_rect()))
		Game.view.orders = Game.view.orders + [{"id": "g" + lesson[0], "order": lesson[1], "summary": "Teste", "cost": {}}]
		await get_tree().create_timer(0.3).timeout
		_check("licao %s termina com a ordem" % lesson[0], world.guide.current() != lesson[0])
		world.close_all()
		await _frames(3)
	_check("licao da confirmacao", world.guide.current() == "confirm", world.guide.current())
	Game.view.round = int(kept[3]) + 1
	await get_tree().create_timer(0.3).timeout
	_check("licao do relatorio", world.guide.current() == "report")
	await _guide_click("Entendi")
	await _guide_click("Ao trono!")
	_check("conselho se despede", world.guide == null and Settings.get_value("guide_done"))
	free.ownerId = was[0]
	free.vis = was[1]
	Game.view.orders = kept[0]
	Game.view.armies = kept[1]
	Game.view.confirmed = kept[2]
	Game.view.round = kept[3]
	Settings.set_value("guide_done", kept[4])
	world.close_all()

func _guide_click(text: String) -> void:
	for b: Button in world.guide.find_children("*", "Button", true, false):
		if b.text == text:
			await _click(b)
			return
	_check("botao do conselho: " + text, false, "não encontrado")

func _test_hud() -> void:
	var hud: Node = world.hud
	for id: String in hud._rail_buttons:
		await _click(hud._rail_buttons[id][0])
		_check("trilho " + id, world._drawer_id == id, "abriu '%s'" % world._drawer_id)
		await _click(hud._rail_buttons[id][0])
		_check("trilho %s fecha" % id, world._drawer == null)
	for id: String in hud._resources:
		await _click(hud._resources[id][0])
		_check("recurso " + id, world._drawer_id == "economy")
		world.close_all()
		await _frames(2)
	await _click(hud._bell)
	_check("sino", world._drawer_id == "events")
	world.close_all()
	await _click(hud._orders)
	_check("ordens", world._drawer_id == "orders")
	await _click(hud._orders)
	_check("ordens fecha", world._drawer == null)
	await _click(hud._chat)
	_check("conversa abre", world._chat != null and world._chat.visible)
	await _click(hud._chat)
	_check("conversa fecha", world._chat != null and not world._chat.visible)
	var before: bool = Game.view.confirmed
	sent.clear()
	await _click(hud._confirm)
	_check("confirmar", sent.any(func(s: String) -> bool: return s.begins_with("turn.confirm")) and Game.view.confirmed != before)
	await _click(hud._confirm)
	_check("desfazer confirmacao", Game.view.confirmed == before)
	for b in hud.find_children("*", "Button", true, false):
		if (b as Button).tooltip_text.begins_with("Menu"):
			await _click(b)
			_check("engrenagem", world._drawer_id == "menu")
			world.close_all()
	var target: Vector2 = world.map_view._target
	await _click(hud.minimap)
	_check("minimapa", world.map_view._target.distance_to(target) > 4.0)
	world.begin_pick("Teste", func(_t: int) -> void: pass)
	await _frames(3)
	await _click(hud._hint.find_children("*", "Button", true, false)[0])
	_check("cancelar escolha", not hud._hint.visible)

func _state() -> int:
	var parts: Array = [world._drawer_id, world._side != null, world._city != null, world._battle != null, world._chat != null and world._chat.visible, world.map_view._target.round(), world.map_view.selected_id, world.hud._hint.visible, sent.size(), UI.has_modal(), Settings.get_value("battle_autoplay"), world.map_view.edge_scroll]
	for root: Node in [world._root, UI]:
		_dump(root, parts)
	return hash(parts)

func _dump(n: Node, parts: Array) -> void:
	if n == world.hud or (n is CanvasItem and not (n as CanvasItem).visible):
		return
	if n is Label or n is Button:
		parts.append(n.text)
	if n is Button:
		parts.append([n.button_pressed, n.disabled, n.theme_type_variation, n.has_theme_stylebox_override("normal")])
	if n is Range:
		parts.append(n.value)
	if n is PopupMenu:
		parts.append(n.visible)
	for c in n.get_children(true):
		_dump(c, parts)

func _buttons(root: Node) -> Array:
	return [] if root == null else root.find_children("*", "BaseButton", true, false).filter(func(b: BaseButton) -> bool: return b.is_visible_in_tree() and not b.disabled)

func _name_of(b: BaseButton) -> String:
	var t: String = b.text if b is Button else ""
	if t == "":
		t = b.tooltip_text.get_slice("\n", 0)
	if t == "":
		for l in b.find_children("*", "Label", true, false):
			t = l.text
			break
	return t

func _reset() -> void:
	UI.close_all_modals()
	if world._battle != null:
		world._battle.closed.emit()
		await _frames(3)
	world.end_pick()
	world.close_all()
	if world._chat != null and world._chat.visible:
		world.toggle_chat()
	await _frames(2)

func _crawl(where: String, open: Callable, root: Callable) -> void:
	await _reset()
	open.call()
	await _frames(6)
	var total := _buttons(root.call()).size()
	_check(where + " tem botoes", total > 0)
	for i in total:
		await _reset()
		open.call()
		await _frames(6)
		var list := _buttons(root.call())
		if i >= list.size():
			break
		var b: BaseButton = list[i]
		var label := _name_of(b)
		var before := _state()
		if b.toggle_mode:
			b.button_pressed = not b.button_pressed
		b.pressed.emit()
		if b is OptionButton:
			(b as OptionButton).show_popup()
		await _frames(5)
		var changed := _state() != before
		if is_instance_valid(b) and b is OptionButton:
			(b as OptionButton).get_popup().hide()
		if changed or await _was_chosen(open, root, i, label):
			passed += 1
		else:
			failures.append("%s: '%s' (%d) nao fez nada" % [where, label, i])
	await _reset()

## Botao de escolha ja marcada: depois de apertar um vizinho, ele precisa reagir
func _was_chosen(open: Callable, root: Callable, i: int, label: String) -> bool:
	for near: int in [i + 1, i - 1, i + 2]:
		await _reset()
		open.call()
		await _frames(6)
		var list := _buttons(root.call())
		if near < 0 or near >= list.size():
			continue
		list[near].pressed.emit()
		await _frames(5)
		# o vizinho pode mudar a quantidade de botoes: procura pelo nome
		list = _buttons(root.call()).filter(func(b: BaseButton) -> bool: return _name_of(b) == label)
		if list.is_empty():
			continue
		var before := _state()
		list[0].pressed.emit()
		await _frames(5)
		if _state() != before:
			return true
	return false

func _test_leave() -> void:
	world.open_panel("menu")
	await _frames(4)
	sent.clear()
	for b in _buttons(world._drawer):
		if b.text == "Sair para as salas":
			b.pressed.emit()
			break
	await _frames(6)
	_check("sair pede confirmacao", UI.has_modal())
	var yes := _buttons(UI).filter(func(b: BaseButton) -> bool: return b is Button and b.theme_type_variation in ["PrimaryButton", "DangerButton"])
	if yes.is_empty():
		failures.append("sair: sem botao de confirmar")
		return
	yes[-1].pressed.emit()
	await get_tree().create_timer(2.0).timeout
	_check("sair avisa o servidor", sent.any(func(s: String) -> bool: return s.begins_with("game.leave")))
	var scene := get_tree().current_scene
	_check("sair volta para as salas", scene != null and scene.scene_file_path.ends_with("lobby_browser.tscn"))
