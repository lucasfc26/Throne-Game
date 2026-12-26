extends Node
## Teste sem tela do autoload Sfx: loops, transicao, tensao em sincronia, volumes e ids ausentes.
var _failures := 0

func check(ok: bool, text: String) -> void:
	print("ok    " if ok else "FALHA ", text)
	if not ok:
		_failures += 1

func _ready() -> void:
	var saved := {}
	for key in ["volume_master", "volume_music", "volume_sfx", "volume_ambience"]:
		saved[key] = Settings.get_value(key)
	await _run()
	# altera so em memoria: as preferencias do jogador nao sao gravadas
	for key: String in saved:
		Settings._values[key] = saved[key]
	print("RESULTADO: ", "tudo certo" if _failures == 0 else "%d falhas" % _failures)
	get_tree().quit(mini(_failures, 1))

func _run() -> void:
	for bus in ["Music", "SFX", "Ambience"]:
		check(AudioServer.get_bus_index(bus) > 0 and AudioServer.get_bus_send(AudioServer.get_bus_index(bus)) == &"Master", "bus " + bus)
	var manifest: Dictionary = Sfx._manifest
	check(manifest.sfx.size() == 33 and manifest.music.size() == 7 and manifest.ambience.size() == 5, "manifesto completo")
	var missing := 0
	for id: String in manifest.sfx:
		for file: String in manifest.sfx[id].files:
			if Sfx._stream(file) == null:
				missing += 1
	check(missing == 0, "todos os efeitos carregam (%d faltando)" % missing)
	for section in ["music", "ambience"]:
		for id: String in manifest[section]:
			_check_loop(id, manifest[section][id])

	Settings._values["volume_music"] = 0.5
	Settings.changed.emit("volume_music")
	var music_bus := AudioServer.get_bus_index("Music")
	check(absf(AudioServer.get_bus_volume_db(music_bus) - linear_to_db(0.5)) < 0.01, "volume segue Settings.changed")
	Settings._values["volume_music"] = 0.0
	Settings.changed.emit("volume_music")
	check(AudioServer.is_bus_mute(music_bus), "volume 0 silencia")
	Settings._values["volume_music"] = 0.6
	Settings.changed.emit("volume_music")

	Sfx.play("nao_existe")
	Sfx.music("nao_existe")
	Sfx.ambience("nao_existe")
	Sfx.music("kingdom")
	Sfx.ambience("forest")
	Sfx.tension(1.0)
	await get_tree().create_timer(3.0).timeout
	var deck: Variant = Sfx._music
	var kingdom: AudioStreamPlayer = deck.players[deck.active]
	check(kingdom.playing and absf(kingdom.volume_linear - 1.0) < 0.01, "reino tocando em volume cheio")
	check(kingdom.stream is AudioStreamSynchronized, "reino e tambores no mesmo stream sincronizado")
	check(absf((kingdom.stream as AudioStreamSynchronized).get_sync_stream_volume(1)) < 0.1, "tensao subiu suavemente ate 0 dB")
	check(absf(kingdom.get_playback_position() - 3.0) < 0.5, "posicao avanca (%.2f s)" % kingdom.get_playback_position())
	Sfx.music("war")
	await get_tree().create_timer(0.75).timeout
	var war: AudioStreamPlayer = deck.players[deck.active]
	check(kingdom.playing and war.playing and kingdom.volume_linear < 0.95 and war.volume_linear > 0.05, "transicao cruzada (%.2f / %.2f)" % [kingdom.volume_linear, war.volume_linear])
	await get_tree().create_timer(1.0).timeout
	check(not kingdom.playing and war.volume_linear > 0.99, "transicao termina e libera o anterior")
	Sfx.music("kingdom")
	check(deck.players[deck.active].get_playback_position() > 2.0 or deck.positions.kingdom > 2.0, "reino retoma de onde parou")
	# trocas rapidas nao podem deixar dois temas presos
	for mood in ["menu", "war", "defeat", "victory"]:
		Sfx.music(mood)
		await get_tree().process_frame
	await get_tree().create_timer(1.8).timeout
	check(int(deck.players[0].playing) + int(deck.players[1].playing) == 1 and deck.id == "victory", "trocas rapidas terminam em um so tema")
	for id: String in manifest.sfx:
		for i in 3:
			Sfx.play(id)
	check(Sfx._voices.filter(func(p: AudioStreamPlayer) -> bool: return p.playing).size() <= Sfx.VOICES, "vozes limitadas")
	Sfx.music("")
	Sfx.ambience("")
	await get_tree().create_timer(1.8).timeout
	check(not deck.players[0].playing and not deck.players[1].playing, "music(\"\") silencia")
	for player: AudioStreamPlayer in Sfx._voices:
		player.stop()
	await get_tree().create_timer(0.3).timeout

## Mistura de verdade a passagem do fim para o inicio e compara com o comeco do arquivo.
func _check_loop(id: String, entry: Dictionary) -> void:
	var wav := Sfx._looped(entry) as AudioStreamWAV
	if wav == null:
		check(false, id + ": nao carregou")
		return
	var length := float(entry.frames) / float(entry.rate)
	var ok := wav.loop_mode == AudioStreamWAV.LOOP_FORWARD and wav.loop_end == int(entry.frames) - 1 and absf(wav.get_length() - length) < 0.01
	var count := int(AudioServer.get_mix_rate() * 0.5)
	var a := wav.instantiate_playback()
	a.start(length - 0.25)
	var across: PackedVector2Array = a.mix_audio(1.0, count)
	var b := wav.instantiate_playback()
	b.start(0.0)
	var start: PackedVector2Array = b.mix_audio(1.0, count)
	# atraso de melhor correlacao entre o trecho depois da emenda e o inicio do arquivo
	var best := 0.0
	var lag := 0
	var base := int(AudioServer.get_mix_rate() * 0.25)
	for d in range(-40, 41):
		var xy := 0.0
		var xx := 0.0
		var yy := 0.0
		for i in range(0, 6000, 3):
			var x := across[base + i + d].x if base + i + d < across.size() else 0.0
			var y := start[i].x
			xy += x * y
			xx += x * x
			yy += y * y
		var c := xy / maxf(1e-9, sqrt(xx * yy))
		if c > best:
			best = c
			lag = d
	var jump := 0.0
	var normal := 0.0
	for i in range(1, across.size()):
		var s := absf(across[i].x - across[i - 1].x)
		if absi(i - base) < 60:
			jump = maxf(jump, s)
		else:
			normal = maxf(normal, s)
	ok = ok and across.size() == count and best > 0.95 and jump <= normal * 1.3 + 0.002
	check(ok, "%s: loop em %d quadros, formato %d, correlacao %.3f (atraso %d), salto %.4f / normal %.4f" % [id, wav.loop_end, wav.format, best, lag, jump, normal])
