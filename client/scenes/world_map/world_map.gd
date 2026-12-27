extends Node2D
## Tela principal da partida: coordena mapa, HUD, paineis, relatorio da rodada, batalhas e som.
const MapView := preload("res://scripts/map/map_view.gd")
const Hud := preload("res://scripts/map/hud.gd")
const GameOver := preload("res://scripts/panels/game_over.gd")
const Guide := preload("res://scripts/map/guide.gd")
const CITY := "res://scenes/kingdom/city_view.tscn"
const CHAT := "res://scenes/interface/chat_panel.tscn"
const BATTLE := "res://scenes/battle/battle_viewer.tscn"
const SETTINGS := "res://scenes/interface/settings_panel.tscn"
const ROOMS := "res://scenes/lobby/lobby_browser.tscn"
const LOCAL := "user://map.cfg"
const PANELS := {
	"kingdom": "kingdom_panel", "economy": "economy_panel", "buildings": "buildings_panel", "army": "army_panel", "diplomacy": "diplomacy_panel",
	"tech": "tech_panel", "explore": "explore_panel", "spy": "spy_panel", "report": "report_panel", "menu": "menu_panel", "orders": "orders_panel", "events": "events_panel",
}
const CENTERED := ["report"]
const CORNER := ["menu", "orders"]

var map_view := MapView.new()
var hud := Hud.new()
var news: Array = []
var guide: Control
## Testes podem responder pedidos sem servidor
var request_override := Callable()

var _ui := CanvasLayer.new()
var _root := Control.new()
var _dim := ColorRect.new()
var _drawer: Control
var _drawer_id := ""
var _side: Control
var _chat: Control
var _city: Control
var _battle: Control
var _banner: Label
var _ribbon: PanelContainer
var _resolving: PanelContainer
var _skip_button: Button
var _pick := Callable()
var _report := {}
var _reporting := false
var _outcome := {}
var _first := true
var _last_round := 0
var _view_dirty := false

func _ready() -> void:
	add_child(map_view)
	_ui.layer = 10
	add_child(_ui)
	_root.theme = UI.theme
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ui.add_child(_root)
	_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_root.add_child(hud)
	hud.build(self)
	map_view.insets = Rect2(Hud.RAIL_W, Hud.TOP_H, 0, Hud.BOTTOM_H)
	_dim.color = Color("#0B0F18A0")
	_dim.visible = false
	_root.add_child(_dim)
	_dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build_overlays()
	var cfg := ConfigFile.new()
	if cfg.load(LOCAL) == OK:
		map_view.edge_scroll = bool(cfg.get_value("map", "edge_scroll", false))
	map_view.territory_clicked.connect(_on_territory)
	map_view.army_clicked.connect(_on_army)
	map_view.hover_changed.connect(_on_hover)
	map_view.camera_changed.connect(hud.minimap.refresh_camera)
	Game.map_changed.connect(_on_map)
	Game.view_changed.connect(_on_view)
	Game.phase_changed.connect(_on_phase)
	Game.report_received.connect(_on_report)
	Game.game_over.connect(_on_game_over)
	get_viewport().size_changed.connect(_layout)
	Net.connected.connect(_join)
	Sfx.music("kingdom")
	Sfx.ambience("wind")
	if Game.view.is_empty():
		_wait_screen(true, "Entrando na partida...")
		if Net.is_ready:
			_join()
	else:
		_on_map()
		_on_view()

func _exit_tree() -> void:
	Sfx.tension(0.0)
	Sfx.ambience("")

func _join() -> void:
	if Game.game_id == "":
		return
	var res := await request("game.join", {"gameId": Game.game_id})
	if not res.ok and is_inside_tree():
		UI.toast(res.message, "bad")
		if Game.view.is_empty():
			UI.go(ROOMS)

func _build_overlays() -> void:
	_ribbon = PanelContainer.new()
	_ribbon.add_theme_stylebox_override("panel", UI.style("title_ribbon", UI.flat(Color("#6E2430"), UI.COLORS.gold, 2), [34, 1, 34, 8]))
	_ribbon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ribbon.modulate.a = 0.0
	_banner = UI.label("", "title")
	_banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_banner.custom_minimum_size.x = 120
	_ribbon.add_child(_banner)
	_root.add_child(_ribbon)
	_ribbon.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_ribbon.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_ribbon.offset_top = 46
	_resolving = UI.panel("dark")
	_resolving.visible = false
	var l: Label = UI.label("", "title")
	l.name = "Texto"
	_resolving.add_child(l)
	_root.add_child(_resolving)
	_resolving.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_resolving.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_resolving.grow_vertical = Control.GROW_DIRECTION_BOTH
	_skip_button = UI.button("Pular marchas", map_view.skip, "skip")
	_skip_button.visible = false
	_root.add_child(_skip_button)
	_skip_button.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_skip_button.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_skip_button.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_skip_button.offset_bottom = -Hud.BOTTOM_H - 10

func _wait_screen(on: bool, text := "") -> void:
	_resolving.visible = on
	(_resolving.get_node("Texto") as Label).text = text

# --- servidor --------------------------------------------------------------------------------------
func request(type: String, data := {}) -> Dictionary:
	if request_override.is_valid():
		return await request_override.call(type, data)
	return await Net.request(type, data)

func submit(order: Dictionary) -> Dictionary:
	var res: Dictionary
	if request_override.is_valid():
		res = await request_override.call("order.submit", {"order": order})
	else:
		res = await Game.submit_order(order)
	if not res.ok:
		UI.toast(res.message, "bad")
	return res

func confirm(on: bool) -> Dictionary:
	if request_override.is_valid():
		return await request_override.call("turn.confirm", {"confirmed": on})
	return await Game.confirm_turn(on)

func diplomacy(action: Dictionary) -> Dictionary:
	var res: Dictionary
	if request_override.is_valid():
		res = await request_override.call("dip.action", {"action": action})
	else:
		res = await Game.diplomacy(action)
	if not res.ok:
		UI.toast(res.message, "bad")
	return res

func cancel(order_id: String) -> void:
	var res := await request("order.cancel", {"orderId": order_id})
	if res.ok:
		Sfx.play("page")
		UI.toast("Ordem cancelada.", "info")
	else:
		UI.toast(res.message, "bad")

func _on_map() -> void:
	if Game.view.is_empty():
		return
	# game.map chega antes de game.state: espera o estado para desenhar tudo coerente
	_view_dirty = true
	if _first:
		map_view.sync_map()

func _on_view() -> void:
	if Game.map.is_empty():
		return
	if not _reporting:
		_wait_screen(false)
	if map_view.playing:
		_view_dirty = true
	elif _view_dirty or map_view.data.width == 0:
		_view_dirty = false
		map_view.sync_map()
	else:
		map_view.sync_view()
	hud.refresh()
	for p in [_drawer, _side]:
		if p != null and p.has_method("refresh") and not (_drawer_id == "report" and p == _drawer):
			p.refresh()
	if _city:
		_city.refresh()
	_mood()
	var round_now := int(Game.view.round)
	if _first:
		_first = false
		map_view.set_zoom_level(2, Vector2(-1, -1), true)
		map_view.focus(int(Game.me().capitalId), true)
		map_view.camera_changed.emit()
		_announce("Rodada %d" % round_now)
		if round_now == 1 and not Settings.get_value("guide_done"):
			start_guide()
	elif round_now != _last_round and not _reporting:
		_announce("Rodada %d" % round_now)
	_last_round = round_now
	if Game.view.outcome != null and _outcome.is_empty():
		_on_game_over(Game.view.outcome)

func _on_phase() -> void:
	hud.refresh()
	match str(Game.phase.get("phase", "")):
		"resolving":
			end_pick()
			_wait_screen(true, "Os arautos recolhem as ordens...")
		"diplomacy":
			_wait_screen(false)
			UI.toast("Ordens trancadas. Agora é a hora da diplomacia.", "diplomacy")
		_:
			if not _reporting:
				_wait_screen(false)

func _announce(text: String) -> void:
	_banner.text = text
	Sfx.play("turn_start")
	var tw := create_tween()
	tw.tween_property(_ribbon, "modulate:a", 1.0, 0.3)
	tw.tween_interval(1.3)
	tw.tween_property(_ribbon, "modulate:a", 0.0, 0.6)

## Tambores conforme inimigos em guerra se aproximam das minhas terras
func _mood() -> void:
	var near := {}
	for t: Dictionary in Game.view.territories:
		if t.has("own"):
			near[int(t.id)] = 2
			for n in t.neighbors:
				near[int(n)] = maxi(1, int(near.get(int(n), 0)))
	var threat := 0.0
	for a: Dictionary in Game.view.armies:
		if not a.mine and near.has(int(a.territoryId)):
			var relation := str(Game.kingdom(a.ownerId).get("relation", "war"))
			if relation in ["war", "neutral"]:
				threat += (0.25 if relation == "war" else 0.08) * int(near[int(a.territoryId)])
	Sfx.tension(clampf(threat, 0.0, 1.0))

# --- relatorio da rodada ---------------------------------------------------------------------------
func _on_report(report: Dictionary) -> void:
	_report = report
	_push_news(report)
	if _reporting:
		return
	_reporting = true
	end_pick()
	close_all()
	_wait_screen(false)
	# o mapa e o estado novos chegam logo depois do relatorio
	var limit := Time.get_ticks_msec() + 1500
	while int(Game.view.get("round", 0)) <= int(report.round) and Game.view.get("outcome") == null and Time.get_ticks_msec() < limit:
		await get_tree().process_frame
	_skip_button.visible = true
	map_view.play_report(report)
	if map_view.playing:
		await map_view.march_finished
	_skip_button.visible = false
	if _view_dirty:
		_view_dirty = false
		map_view.sync_map()
		hud.refresh()
	if Settings.get_value("battle_autoplay"):
		for b: Dictionary in report.get("battles", []):
			if b.involved:
				await watch_battle(str(b.id))
	_reporting = false
	if not _outcome.is_empty():
		_show_outcome()
		return
	open_panel("report", {"report": report})
	_announce("Rodada %d" % int(Game.view.get("round", 1)))

func _push_news(report: Dictionary) -> void:
	news.clear()
	for p in report.get("phases", []):
		for it in p.items:
			news.append(it)
	news.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return _weight(a) > _weight(b))
	hud.reset_ticker()

func _weight(n: Dictionary) -> int:
	return {"war": 4, "bad": 3, "diplomacy": 2, "good": 1}.get(n.tone, 0)

func watch_battle(id: String) -> void:
	if _battle != null:
		return
	if not ResourceLoader.exists(BATTLE):
		UI.toast("O visualizador de batalhas não está disponível.", "bad")
		return
	var res := await request("battle.get", {"battleId": id})
	if not res.ok:
		UI.toast(res.message, "bad")
		return
	var scene: PackedScene = load(BATTLE)
	if scene == null:
		return
	_battle = scene.instantiate()
	_root.add_child(_battle)
	map_view.input_enabled = false
	map_view.visible = false
	Sfx.music("war")
	Sfx.ambience("battle")
	_battle.play(res.data)
	await _battle.closed
	_battle.queue_free()
	_battle = null
	map_view.visible = true
	map_view.input_enabled = true
	map_view.camera.make_current()
	Sfx.music("kingdom")
	Sfx.ambience("wind")

func _on_game_over(outcome: Dictionary) -> void:
	_outcome = outcome
	if not _reporting:
		_show_outcome()

func _show_outcome() -> void:
	if guide != null:
		guide.finish()
	close_all()
	_wait_screen(false)
	var g := GameOver.new()
	_root.add_child(g)
	g.show_outcome(self, _outcome)

# --- mapa ------------------------------------------------------------------------------------------
func _on_territory(id: int) -> void:
	if _pick.is_valid():
		if id < 0:
			return
		var cb := _pick
		end_pick()
		Sfx.play("click")
		cb.call(id)
		return
	if id < 0:
		close_side()
		return
	Sfx.play("click")
	open_territory(id)

func _on_army(id: String) -> void:
	for a: Dictionary in Game.view.armies:
		if a.id == id:
			if _pick.is_valid() or not a.mine:
				_on_territory(int(a.territoryId))
			else:
				Sfx.play("horse")
				map_view.select(int(a.territoryId))
				open_panel("army", {"tab": "march", "army": id})

func _on_hover(id: int, army: String) -> void:
	if map_view.playing:
		hud.hide_tip()
		return
	hud.map_tip(id, army)

func begin_pick(text: String, on_pick: Callable) -> void:
	_pick = on_pick
	hud.show_hint(text)

func end_pick() -> void:
	_pick = Callable()
	hud.show_hint("")

func hint_cancelled() -> void:
	end_pick()

func focus_territory(id: int) -> void:
	map_view.focus(id)
	map_view.select(id)

func set_edge_scroll(on: bool) -> void:
	map_view.edge_scroll = on
	var cfg := ConfigFile.new()
	cfg.set_value("map", "edge_scroll", on)
	cfg.save(LOCAL)

# --- paineis ---------------------------------------------------------------------------------------
func open_territory(id: int, tab := "") -> void:
	map_view.select(id)
	hud.hide_tip()
	if _drawer != null and _drawer_id not in CORNER and _drawer.size.x > _root.size.x - Hud.RAIL_W - 290.0:
		close_drawer()
	if _side != null:
		_side.show_territory(id, tab)
		_side.refresh()
	else:
		_side = _make("territory_panel", {"territory": id, "tab": tab if tab != "" else "overview"})
		Sfx.play("open")
	_layout()

func toggle_panel(id: String) -> void:
	if _drawer_id == id:
		close_drawer()
	else:
		open_panel(id)

func open_panel(id: String, args := {}) -> void:
	if not PANELS.has(id):
		return
	end_pick()
	if _city:
		close_city()
	if _drawer != null and _drawer_id == id and id == "army":
		_drawer.apply_args(args)
		_drawer.refresh()
		return
	close_drawer(false)
	hud.hide_tip()
	_drawer_id = id
	_drawer = _make(PANELS[id], args)
	_dim.visible = id in CENTERED
	if _dim.visible:
		_root.move_child(_dim, -1)
		_root.move_child(_drawer, -1)
	if _side != null and id not in CORNER and _drawer.wanted_width > _root.size.x - Hud.RAIL_W - 290.0:
		close_side()
	hud.set_active(id)
	Sfx.play("page" if id in ["report", "events"] else "open")
	_layout()

func _make(file: String, args: Dictionary) -> Control:
	var p: Control = (load("res://scripts/panels/%s.gd" % file) as GDScript).new()
	_root.add_child(p)
	p.setup(self, args)
	p.modulate.a = 0.0
	p.create_tween().tween_property(p, "modulate:a", 1.0, 0.12)
	return p

func _layout() -> void:
	var v := _root.size if _root.size.x > 0 else get_viewport_rect().size
	var top := Hud.TOP_H + 3.0
	var height := v.y - top - Hud.BOTTOM_H - 3.0
	if _drawer != null:
		var w: float = minf(_drawer.wanted_width, v.x - Hud.RAIL_W - 8.0)
		if _drawer_id in CENTERED:
			var h: float = minf(height, 460.0)
			_place(_drawer, Rect2((v.x - w) * 0.5, top + (height - h) * 0.5, w, h))
		elif _drawer_id == "menu":
			_place(_drawer, Rect2(v.x - w - 4, top, w, 0))
		elif _drawer_id == "orders":
			var h: float = minf(height, 300.0)
			_place(_drawer, Rect2(v.x - w - 4, v.y - Hud.BOTTOM_H - 4 - h, w, h))
		else:
			_place(_drawer, Rect2(Hud.RAIL_W + 3, top, w, height))
	if _side != null:
		_place(_side, Rect2(v.x - _side.wanted_width - 3, top, _side.wanted_width, height))
	if _chat != null:
		var cx: float = v.x - 300.0 - (_side.wanted_width + 6 if _side != null else 4)
		_place(_chat, Rect2(cx, v.y - Hud.BOTTOM_H - 4 - 200, 296, 200))
	hud.minimap.visible = _drawer == null or _drawer_id in CORNER or _drawer_id in CENTERED
	map_view.insets = Rect2(Hud.RAIL_W + (_drawer.wanted_width if _drawer != null and _drawer_id not in CORNER and _drawer_id not in CENTERED else 0.0), Hud.TOP_H, _side.wanted_width if _side != null else 0.0, Hud.BOTTOM_H)

func _place(c: Control, r: Rect2) -> void:
	c.set_anchors_preset(Control.PRESET_TOP_LEFT)
	c.position = r.position.round()
	c.size = r.size.round()

func close_panel(p: Control) -> void:
	if p == _side:
		close_side()
	else:
		close_drawer()

func close_drawer(sound := true) -> void:
	if _drawer == null:
		return
	if _drawer.has_method("closing"):
		_drawer.closing()
	_drawer.queue_free()
	_drawer = null
	_drawer_id = ""
	_dim.visible = false
	hud.set_active("")
	if sound:
		Sfx.play("close")
	_layout()

func close_side() -> void:
	map_view.select(-1)
	if _side == null:
		return
	_side.queue_free()
	_side = null
	Sfx.play("close")
	_layout()

func close_all() -> void:
	close_drawer(false)
	close_side()
	close_city()

func open_city(id: int) -> void:
	close_drawer(false)
	close_side()
	if _city:
		return
	_city = (load(CITY) as PackedScene).instantiate()
	_root.add_child(_city)
	_city.show_city(self, id)
	map_view.input_enabled = false
	map_view.visible = false
	hud.minimap.visible = false
	hud.hide_tip()
	_root.move_child(hud, -1)
	Sfx.play("door")
	Sfx.ambience("kingdom")

func close_city() -> void:
	if _city == null:
		return
	_city.queue_free()
	_city = null
	_root.move_child(hud, 0)
	map_view.input_enabled = true
	map_view.visible = true
	Sfx.ambience("wind")
	_layout()

func toggle_chat() -> void:
	if _chat == null:
		if not ResourceLoader.exists(CHAT):
			UI.toast("A conversa não está disponível.", "bad")
			return
		_chat = (load(CHAT) as PackedScene).instantiate()
		_root.add_child(_chat)
		if _chat.has_signal("unread_changed"):
			_chat.connect("unread_changed", hud.set_unread)
		Sfx.play("open")
		_layout()
		return
	_chat.visible = not _chat.visible
	_root.move_child(_chat, -1)
	_layout()

func open_chat(kingdom_id: String) -> void:
	if _chat == null or not _chat.visible:
		toggle_chat()
	_root.move_child(_chat, -1)
	if _chat != null and _chat.has_method("open_private"):
		_chat.call("open_private", kingdom_id)

## Licoes do conselho: abrem sozinhas na primeira partida e, depois, pelo menu.
func start_guide() -> void:
	if guide != null:
		guide.finish()
	guide = Guide.new()
	_root.add_child(guide)
	guide.begin(self)

func open_settings() -> void:
	UI.modal("Configurações", (load(SETTINGS) as PackedScene).instantiate())

func leave() -> void:
	await request("game.leave")
	Game.reset_match()
	UI.go(ROOMS)

func abandon() -> void:
	var res := await request("game.abandon")
	if not res.ok:
		UI.toast(res.message, "bad")
		return
	Game.reset_match()
	UI.go(ROOMS)

func _unhandled_input(event: InputEvent) -> void:
	if _battle != null or not event is InputEventKey or not event.pressed or event.echo:
		return
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		if map_view.playing:
			map_view.skip()
		elif _pick.is_valid():
			end_pick()
		elif _drawer != null:
			close_drawer()
		elif _city != null and _city.has_method("escape"):
			_city.escape()
		elif _side != null:
			close_side()
		elif _chat != null and _chat.visible:
			toggle_chat()
		else:
			open_panel("menu")
	elif event.keycode == KEY_SPACE:
		get_viewport().set_input_as_handled()
		if map_view.playing:
			map_view.skip()
		else:
			hud.confirm_turn()
