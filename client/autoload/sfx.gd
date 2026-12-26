extends Node
## Musica dinamica, efeitos e ambiente. Arquivos gerados por tools/audio; ver manifest/audio.json.
## Um arquivo ausente nunca gera erro: o som apenas nao toca.
const MANIFEST := "res://assets/manifest/audio.json"
const BUSES := {"Music": "volume_music", "SFX": "volume_sfx", "Ambience": "volume_ambience"}
const FADE := 1.5
const VOICES := 20
const MAX_SAME := 4 # copias simultaneas do mesmo efeito
const MIN_GAP_MS := 35 # evita empilhar o mesmo efeito no mesmo instante
const SILENT_DB := -60.0
## Musicas de gestao retomam de onde pararam; as dramaticas comecam do inicio.
const RESUMES := ["menu", "kingdom", "diplomacy"]

var _manifest := {"sfx": {}, "music": {}, "ambience": {}}
var _streams := {} # caminho -> AudioStream ou null
var _voices: Array[AudioStreamPlayer] = []
var _voice_ids: Array[String] = []
var _voice_started: Array[int] = []
var _last_played := {} # id -> ms
var _last_variant := {} # id -> indice
var _music := Deck.new()
var _ambience := Deck.new()
var _kingdom_sync: AudioStreamSynchronized
var _tension_target := 0.0
var _tension_now := 0.0

## Dois tocadores que se alternam para fazer a transicao cruzada.
class Deck:
	var players: Array[AudioStreamPlayer] = []
	var active := 0
	var id := ""
	var tween: Tween
	var positions := {}

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_load_manifest()
	_setup_buses()
	for i in VOICES:
		_voices.append(_make_player("SFX"))
		_voice_ids.append("")
		_voice_started.append(0)
	for deck: Deck in [_music, _ambience]:
		for i in 2:
			deck.players.append(_make_player("Music" if deck == _music else "Ambience"))
	Settings.changed.connect(_on_setting_changed)

func _process(delta: float) -> void:
	if is_equal_approx(_tension_now, _tension_target):
		return
	_tension_now = move_toward(_tension_now, _tension_target, delta / 2.5)
	_apply_tension()

# --- API publica ---

## Toca um efeito com variacao e altura aleatorias.
func play(id: String, pitch_variation := 0.06) -> void:
	var entry: Dictionary = _manifest.sfx.get(id, {})
	var files: Array = entry.get("files", [])
	var now := Time.get_ticks_msec()
	if files.is_empty() or now - int(_last_played.get(id, -1000)) < MIN_GAP_MS:
		return
	var variant := randi() % files.size()
	if files.size() > 1 and variant == int(_last_variant.get(id, -1)):
		variant = (variant + 1) % files.size()
	var stream := _stream(files[variant])
	if stream == null:
		return
	_last_played[id] = now
	_last_variant[id] = variant
	var slot := _free_voice(id)
	_voice_ids[slot] = id
	_voice_started[slot] = now
	var player := _voices[slot]
	player.stream = stream
	player.volume_db = float(entry.get("volume_db", 0.0)) + randf_range(-1.0, 0.5)
	player.pitch_scale = maxf(0.1, 1.0 + randf_range(-pitch_variation, pitch_variation))
	player.play()

## menu, kingdom, diplomacy, war, victory, defeat; "" silencia.
func music(mood: String) -> void:
	_switch(_music, mood, _music_stream(mood), _manifest.music.get(mood, {}))

## Intensidade (0..1) da camada de tambores sobre a musica do reino.
func tension(amount: float) -> void:
	_tension_target = clampf(amount, 0.0, 1.0)

## kingdom, forest, wind, rain, battle; "" silencia.
func ambience(id: String) -> void:
	var entry: Dictionary = _manifest.ambience.get(id, {})
	_switch(_ambience, id, _looped(entry), entry)

# --- transicoes ---

func _switch(deck: Deck, id: String, stream: AudioStream, entry: Dictionary) -> void:
	if id == deck.id:
		return
	var old := deck.players[deck.active]
	if old.playing and deck.id in RESUMES:
		deck.positions[deck.id] = old.get_playback_position()
	deck.id = id
	if deck.tween:
		deck.tween.kill()
	deck.active = 1 - deck.active
	var fresh := deck.players[deck.active]
	fresh.stop()
	fresh.stream = stream
	deck.tween = create_tween().set_parallel()
	if old.playing:
		deck.tween.tween_property(old, "volume_linear", 0.0, FADE).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)
		deck.tween.tween_callback(old.stop).set_delay(FADE)
	if stream:
		fresh.volume_linear = 0.0
		var length := float(entry.get("frames", 0)) / maxf(1.0, float(entry.get("rate", 1)))
		fresh.play(fmod(float(deck.positions.get(id, 0.0)), length) if length > 0.0 else 0.0)
		deck.tween.tween_property(fresh, "volume_linear", db_to_linear(float(entry.get("volume_db", 0.0))), FADE).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)

## O reino toca sincronizado (amostra a amostra) com a camada de tensao, que tem o mesmo tamanho.
func _music_stream(mood: String) -> AudioStream:
	var base := _looped(_manifest.music.get(mood, {}))
	if mood != "kingdom" or base == null:
		return base
	if _kingdom_sync == null:
		var drums := _looped(_manifest.music.get("tension", {}))
		if drums == null:
			return base
		_kingdom_sync = AudioStreamSynchronized.new()
		_kingdom_sync.stream_count = 2
		_kingdom_sync.set_sync_stream(0, base)
		_kingdom_sync.set_sync_stream(1, drums)
		_apply_tension()
	return _kingdom_sync

func _apply_tension() -> void:
	if _kingdom_sync:
		_kingdom_sync.set_sync_stream_volume(1, SILENT_DB if _tension_now <= 0.001 else maxf(SILENT_DB, linear_to_db(_tension_now)))

# --- recursos ---

func _load_manifest() -> void:
	if not FileAccess.file_exists(MANIFEST):
		return
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(MANIFEST))
	if data is Dictionary:
		for section: String in _manifest:
			if data.get(section) is Dictionary:
				_manifest[section] = data[section]

func _stream(path: String) -> AudioStream:
	if not _streams.has(path):
		_streams[path] = load(path) as AudioStream if ResourceLoader.exists(path) else null
	return _streams[path]

## O importador nao marca loop: os limites vem do manifesto ou, na falta dele, do tamanho dos dados.
func _looped(entry: Dictionary) -> AudioStream:
	var stream := _stream(entry.get("file", ""))
	var wav := stream as AudioStreamWAV
	if wav and wav.loop_mode == AudioStreamWAV.LOOP_DISABLED:
		var frames := _frame_count(wav)
		wav.loop_begin = 0
		# loop_end e inclusivo: apontar para depois do ultimo quadro toca uma amostra de lixo a cada volta
		wav.loop_end = mini(frames, int(entry.get("frames", frames))) - 1
		wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
	return stream

func _frame_count(wav: AudioStreamWAV) -> int:
	var channels := 2 if wav.stereo else 1
	match wav.format:
		AudioStreamWAV.FORMAT_8_BITS:
			return wav.data.size() / channels
		AudioStreamWAV.FORMAT_16_BITS:
			return wav.data.size() / (2 * channels)
	return roundi(wav.get_length() * wav.mix_rate) # comprimidos (QOA, ADPCM)

# --- vozes e volumes ---

func _make_player(bus: String) -> AudioStreamPlayer:
	var player := AudioStreamPlayer.new()
	player.bus = bus
	add_child(player)
	return player

## Voz livre; se o efeito ja soa demais, ou se todas estao ocupadas, reaproveita a mais antiga.
func _free_voice(id: String) -> int:
	var free := -1
	var oldest := 0
	var oldest_same := -1
	var same := 0
	for i in VOICES:
		if not _voices[i].playing:
			if free < 0:
				free = i
			continue
		if _voice_started[i] < _voice_started[oldest] or not _voices[oldest].playing:
			oldest = i
		if _voice_ids[i] == id:
			same += 1
			if oldest_same < 0 or _voice_started[i] < _voice_started[oldest_same]:
				oldest_same = i
	if same >= MAX_SAME:
		return oldest_same
	return free if free >= 0 else oldest

func _setup_buses() -> void:
	for bus: String in BUSES:
		if AudioServer.get_bus_index(bus) < 0:
			AudioServer.add_bus()
			var index := AudioServer.bus_count - 1
			AudioServer.set_bus_name(index, bus)
			AudioServer.set_bus_send(index, "Master")
	# muitas vozes juntas na batalha nao podem distorcer
	if AudioServer.get_bus_effect_count(0) == 0:
		AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new())
	_on_setting_changed("volume_master")
	for bus: String in BUSES:
		_on_setting_changed(BUSES[bus])

func _on_setting_changed(key: String) -> void:
	var index := 0
	if key != "volume_master":
		var bus: Variant = BUSES.find_key(key)
		if bus == null:
			return
		index = AudioServer.get_bus_index(bus)
	var volume := clampf(float(Settings.get_value(key)), 0.0, 1.0)
	AudioServer.set_bus_mute(index, volume <= 0.001)
	AudioServer.set_bus_volume_db(index, linear_to_db(maxf(volume, 0.001)))
