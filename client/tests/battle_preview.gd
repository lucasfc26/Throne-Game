extends Control
## Fotografa o visualizador: -- --record=siege|field|dungeon|fake_siege|caminho.json --at=1.5,4 --out=nome [--view=0..3] [--hud=0] [--wall=n] [--biome=] [--weather=]
const Fake := preload("res://tests/battle_fake.gd")

func _ready() -> void:
	var viewer: Control = load("res://scenes/battle/battle_viewer.tscn").instantiate()
	add_child(viewer)
	if Game.catalog.is_empty():
		Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	await get_tree().process_frame
	var rec := load_record(_arg("record", "siege"))
	if _arg("biome") != "": rec.biome = _arg("biome")
	if _arg("weather") != "": rec.weather = _arg("weather")
	if _arg("wall") != "" and rec.fort is Dictionary: rec.fort.wallLevel = int(_arg("wall")); rec.fort.castleLevel = clampi(int(_arg("wall")) + 1, 1, 5)
	var t0 := Time.get_ticks_msec()
	viewer.play(rec)
	print("carregado em ", Time.get_ticks_msec() - t0, " ms; quadros=", viewer.data.n, " bonecos=", viewer.world.choreo.actors.size(), " escala=", viewer.data.scale, " etapas=", viewer.data.chapters)
	if _arg("fps") != "":
		await _measure(viewer)
		return
	viewer.playing = false
	viewer.view = int(_arg("view", "0"))
	if _arg("hud", "1") == "0": viewer.hud.visible = false
	var i := 0
	for at in _arg("at", "1").split(","):
		var time: float = float(at) if not at.begins_with("e") else viewer.t_end() + float(at.substr(1))
		viewer.seek(time)
		if _arg("cam") != "":
			var c := _arg("cam").split("x")
			viewer.view = 3; viewer.free_pos = Vector2(float(c[0]), float(c[1])); viewer.free_zoom = float(c[2]); viewer.seek(time)
		if time >= viewer.t_end() and _arg("result", "1") == "1": viewer.skip()
		if _arg("stats") == "1" and i == 0: viewer.hud.toggle_stats()
		for f in int(_arg("wait", "3")): await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("res://../.tools/preview/battle_%s_%d.png" % [_arg("out", "shot"), i])
		i += 1
	get_tree().quit()

## --fps=1: reproduz a batalha inteira em tempo real e mede cada quadro (use com --disable-vsync).
func _measure(viewer: Control) -> void:
	viewer.speed = float(_arg("fps"))
	var times: Array[float] = []
	var before := Time.get_ticks_usec()
	while viewer.result == null:
		await get_tree().process_frame
		var now := Time.get_ticks_usec()
		times.append((now - before) / 1000.0)
		before = now
	var total := 0.0
	for x in times: total += x
	var late := times.filter(func(x: float) -> bool: return x > 16.7).size()
	times.sort()
	print("fps medio %.0f; p99 %.1f ms; pior %.1f ms; acima de 16,7 ms: %d de %d; duracao %.1f s" % [times.size() * 1000.0 / total, times[int(times.size() * 0.99)], times[-1], late, times.size(), total / 1000.0])
	get_tree().quit()

func _arg(key: String, fallback := "") -> String:
	var v: String = Settings.arg(key)
	return v if v != "" else fallback

static func load_record(id: String) -> Dictionary:
	if id.begins_with("fake"):
		return Fake.make(id.trim_prefix("fake_"), 77)
	var path := id if id.ends_with(".json") else "res://data/fixtures/battle_%s.json" % id
	return JSON.parse_string(FileAccess.get_file_as_string(path))
