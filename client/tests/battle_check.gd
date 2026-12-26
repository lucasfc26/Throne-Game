extends Node
## Verificacao automatica: em todo quadro, bonecos vivos == ceil(homens / escala); estado final exibido == record.result.
## Uso: godot --path client res://tests/battle_check.tscn  (aceita --headless). Sai com codigo 1 se algo divergir.
const Preview := preload("res://tests/battle_preview.gd")
const Fake := preload("res://tests/battle_fake.gd")
var failures := 0

func _ready() -> void:
	Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	var cases := {}
	for id in ["siege", "field", "dungeon"]:
		if FileAccess.file_exists("res://data/fixtures/battle_%s.json" % id):
			cases[id] = Preview.load_record(id)
	for extra: String in Settings.arg("record").split(",", false):
		cases[extra] = Preview.load_record(extra)
	for w in range(1, 5):
		cases["falso_cerco_%d" % w] = Fake.make("siege", 40 + w, {"wall_level": w, "a_wins": w != 3})
	cases["falso_campo"] = Fake.make("field", 5, {"a_wins": false, "biome": "snow", "weather": "snow"})
	cases["falsa_masmorra"] = Fake.make("dungeon", 6)
	for id: String in cases:
		await _check(id, cases[id])
	print("battle_check: %d caso(s), %d falha(s)" % [cases.size(), failures])
	get_tree().quit(1 if failures else 0)

func _expect(ok: bool, text: String) -> void:
	if not ok:
		failures += 1
		if failures < 30:
			printerr("FALHA ", text)

func _check(id: String, rec: Dictionary) -> void:
	var viewer: Control = load("res://scenes/battle/battle_viewer.tscn").instantiate()
	add_child(viewer)
	var t0 := Time.get_ticks_msec()
	viewer.play(rec)
	viewer.playing = false
	var load_ms := Time.get_ticks_msec() - t0
	var data: RefCounted = viewer.data
	var world: Node2D = viewer.world
	var total := 0
	for g in data.groups.size():
		total += data.sprites(g, 0)
	_expect(total <= 160, "%s: %d bonecos" % [id, total])
	# ida, volta e saltos: a busca tem de dar sempre o mesmo resultado
	var order := range(0, data.n + 1)
	order.append_array(range(data.n, -1, -1))
	order.append_array([data.n / 2, 0, data.n])
	for b: int in order:
		viewer.seek(float(b))
		for g in data.groups.size():
			var men: int = data.rec.groups[g].count if b == 0 else int(data.rec.frames[b - 1].counts[data.groups[g].id])
			var want := ceili(men / float(data.scale))
			_expect(world.living(g) == want, "%s quadro %d grupo %s: %d bonecos, esperado %d" % [id, b, data.groups[g].id, world.living(g), want])
			_expect((want == 0) == (men == 0), "%s: zero bonecos com gente viva" % id)
	# visiveis de verdade: um boneco vivo nunca esta escondido ou com aparencia de corpo
	for v in world._views:
		if v.a.group >= 0 and world.t >= v.a.born and world.t < v.a.die:
			_expect(v.s.visible and v.s.modulate.a > 0.99, "%s: vivo invisivel" % id)
	viewer.skip()
	var result: Dictionary = rec.result
	for g in data.groups.size():
		var r: Dictionary = result.groups[data.groups[g].id]
		_expect(data.men_at(g, world.t) == int(r.survived), "%s: %s termina com %d, resultado %d" % [id, data.groups[g].id, data.men_at(g, world.t), int(r.survived)])
		_expect(world.living(g) == ceili(int(r.survived) / float(data.scale)), "%s: bonecos finais" % id)
		_expect(int(r.start) == int(r.dead) + int(r.wounded) + int(r.survived), "%s: soma do grupo" % id)
	_expect(viewer.result != null, id + ": tela de resultado")
	var last: Dictionary = rec.frames[-1]
	_expect(is_equal_approx(data.series(data.castle, world.t), float(last.castle)) and is_equal_approx(data.series(data.wall, world.t), float(last.wall)), id + ": estruturas finais")
	var closed := [false]
	viewer.closed.connect(func() -> void: closed[0] = true)
	viewer.restart()
	_expect(viewer.result == null and viewer.playing, id + ": recomecar")
	viewer.close()
	_expect(closed[0], id + ": sinal closed")
	print("%s: %d quadros, %d bonecos, escala 1:%d, carga %d ms" % [id, data.n, world.choreo.actors.size(), data.scale, load_ms])
	viewer.queue_free()
	await get_tree().process_frame
