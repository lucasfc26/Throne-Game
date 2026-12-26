extends Control
## Replay assistido de uma batalha ja calculada pelo servidor. T e medido em quadros do motor (~1,1 s cada em 1x).
signal closed

const Data := preload("res://scripts/battle/battle_data.gd")
const World := preload("res://scripts/battle/battle_world.gd")
const Choreo := preload("res://scripts/battle/battle_choreo.gd")
const Hud := preload("res://scripts/battle/battle_hud.gd")
const Result := preload("res://scripts/battle/battle_result.gd")
const SPEEDS := [0.5, 1.0, 2.0, 4.0]
enum View { WIDE, ATTACKER, DEFENDER, FREE }

var data: Data
var world: World
var hud: Hud
var result: Result
var t := 0.0
var playing := false
var speed := 1.0
var view := View.WIDE
var free_pos := Vector2(780, 330)
var free_zoom := 1.0
var cam := Vector3(780, 330, 1.0)
var _stage: Control
var _weather: ColorRect
var _flash: ColorRect
var _sound_at := 0
var _last_sound := {}
var _dragging := false
var _finished := false
var _throttle := {"sword": 110, "shield": 160, "arrow": 90, "bow": 130, "horse": 700, "step": 500, "march": 900, "drum": 700, "death": 260, "wall_hit": 160, "explosion": 180, "catapult": 160, "crowd_panic": 1500, "crowd_cheer": 1500, "horn": 900}

func _ready() -> void:
	theme = UI.theme
	mouse_filter = Control.MOUSE_FILTER_STOP
	clip_contents = true
	set_process(false)

func play(record: Dictionary) -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	data = Data.new(record)
	var back := ColorRect.new()
	back.color = Color("#0B0F18")
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	back.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(back)
	_stage = Control.new()
	_stage.set_anchors_preset(Control.PRESET_FULL_RECT)
	_stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_stage)
	world = World.new()
	_stage.add_child(world)
	world.setup(data)
	_weather = ColorRect.new()
	_weather.set_anchors_preset(Control.PRESET_FULL_RECT)
	_weather.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var m := ShaderMaterial.new()
	m.shader = preload("res://scripts/battle/weather.gdshader")
	m.set_shader_parameter("kind", 0 if data.dungeon else {"clear": 0, "rain": 1, "storm": 2, "fog": 3, "snow": 4}.get(str(record.get("weather", "clear")), 0))
	m.set_shader_parameter("vignette", 1.25 if data.dungeon else 0.42)
	_weather.material = m
	add_child(_weather)
	_flash = ColorRect.new()
	_flash.set_anchors_preset(Control.PRESET_FULL_RECT)
	_flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_flash.color = Color(1, 0.96, 0.86, 0)
	add_child(_flash)
	hud = Hud.new()
	hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(hud)
	hud.setup(self)
	result = null
	_finished = false
	Sfx.music("war")
	Sfx.ambience("battle")
	Sfx.play("horn")
	speed = 1.0
	playing = true
	view = View.WIDE
	seek(-Choreo.PRE + 0.4)
	set_process(true)
	grab_focus.call_deferred()

func t_start() -> float:
	return -Choreo.PRE + 0.4

## Fim da reproducao: quadros do motor + celebracao
func t_end() -> float:
	return data.n + 3.0

func seek(time: float, snap := true) -> void:
	t = clampf(time, t_start(), t_end())
	_sound_at = _sound_index(t)
	if t < t_end():
		_finished = false
		if result != null:
			result.queue_free()
			result = null
	_render(1.0 if snap else 0.0)
	hud.on_seek()

func restart() -> void:
	seek(t_start())
	playing = true
	Sfx.play("horn")

func skip() -> void:
	seek(t_end())
	_finish()

func toggle() -> void:
	if _finished:
		restart()
		return
	playing = not playing

func set_view(v: int) -> void:
	if v == View.FREE:
		free_pos = Vector2(cam.x, cam.y)
		free_zoom = cam.z
	view = v

func close() -> void:
	playing = false
	set_process(false)
	Sfx.music("kingdom")
	Sfx.ambience("kingdom")
	closed.emit()

func _sound_index(time: float) -> int:
	var i := 0
	while i < world.choreo.sounds.size() and world.choreo.sounds[i].t < time:
		i += 1
	return i

func _slow() -> float:
	for m: Dictionary in world.choreo.moments:
		if t >= m.t - 0.04 and t < m.t + 0.42:
			return m.slow
	return 1.0

func _process(delta: float) -> void:
	delta = minf(delta, 0.1)
	if playing and t < t_end():
		var before := t
		t = minf(t + delta * speed * _slow() / Choreo.TICK, t_end())
		_play_sounds(before)
	if view == View.FREE:
		var pan := Vector2(Input.get_axis("ui_left", "ui_right"), Input.get_axis("ui_up", "ui_down"))
		free_pos += pan * delta * 520.0 / free_zoom
	_render(1.0 - pow(0.02, delta * maxf(1.0, speed * 0.7)))
	if t >= t_end() and not _finished:
		_finish()

func _play_sounds(_before: float) -> void:
	var list: Array = world.choreo.sounds
	var now := Time.get_ticks_msec()
	while _sound_at < list.size() and list[_sound_at].t <= t:
		var id: String = list[_sound_at].id
		_sound_at += 1
		if now - int(_last_sound.get(id, -99999)) >= int(_throttle.get(id, 200)):
			_last_sound[id] = now
			Sfx.play(id)

func _target_cam() -> Vector3:
	var f := clampf(t + Choreo.PRE, 0.0, world.choreo.focus.size() - 1.001)
	var i := int(f)
	var wide: Vector3 = world.choreo.focus[i].lerp(world.choreo.focus[i + 1], smoothstep(0.0, 1.0, f - i))
	match view:
		View.ATTACKER, View.DEFENDER:
			var p := world.center_of(0 if view == View.ATTACKER else 1)
			return Vector3(p.x, 0.0, 1.35)
		View.FREE:
			return Vector3(free_pos.x, free_pos.y, free_zoom)
	return wide

func _render(weight: float) -> void:
	world.seek(t)
	var target := _target_cam()
	var zoom_y := 386.0 - 48.0 / target.z
	if view != View.FREE:
		target.y = zoom_y
	cam = cam.lerp(target, weight)
	var half := size * 0.5 / cam.z
	var lo := -120.0
	var hi := world.map.width + 120.0
	cam.x = clampf(cam.x, lo + half.x, maxf(lo + half.x, hi - half.x))
	cam.y = clampf(cam.y, World.SKY_TOP + half.y, maxf(World.SKY_TOP + half.y, 800.0 - half.y))
	if view == View.FREE:
		free_pos = Vector2(clampf(free_pos.x, lo + half.x, maxf(lo + half.x, hi - half.x)), clampf(free_pos.y, World.SKY_TOP + half.y, maxf(World.SKY_TOP + half.y, 800.0 - half.y)))
	var calm: bool = Settings.get_value("reduce_flashes")
	var jolt := world.shake_at(t) * (0.0 if calm else 1.0)
	world.scale = Vector2(cam.z, cam.z)
	world.position = (size * 0.5 - Vector2(cam.x, cam.y) * cam.z + jolt).round()
	world.parallax(Vector2(cam.x, cam.y), size / cam.z)
	var m := _weather.material as ShaderMaterial
	m.set_shader_parameter("t", (t + Choreo.PRE) * Choreo.TICK)
	m.set_shader_parameter("view", size)
	m.set_shader_parameter("cam", Vector2(cam.x, cam.y) * cam.z)
	var glow := world.flash_at(t)
	var bolt := _lightning()
	_flash.color.a = 0.0 if calm else clampf(maxf(glow, bolt), 0.0, 0.7)
	hud.refresh(t)

func _lightning() -> float:
	if str(data.rec.get("weather", "")) != "storm":
		return 0.0
	var clock := (t + Choreo.PRE) * Choreo.TICK
	var slot := floori(clock / 6.0)
	var at: float = data.rnd(slot, 990) * 5.0
	var ago := clock - slot * 6.0 - at
	if ago < 0.0 or ago > 0.4:
		return 0.0
	if ago < 0.05 and playing and Time.get_ticks_msec() - int(_last_sound.get("thunder", -9999)) > 1500:
		_last_sound["thunder"] = Time.get_ticks_msec()
		Sfx.play("thunder")
	return 0.42 * (1.0 - ago / 0.4) * (1.0 if fmod(ago, 0.14) < 0.08 else 0.35)

func _finish() -> void:
	_finished = true
	playing = false
	result = Result.new()
	result.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(result)
	result.setup(self)
	Sfx.play("crowd_cheer")

func _unhandled_key_input(event: InputEvent) -> void:
	if not is_visible_in_tree() or data == null or not event.is_pressed():
		return
	var handled := true
	match (event as InputEventKey).keycode:
		KEY_SPACE: toggle()
		KEY_ESCAPE:
			if hud.stats_open():
				hud.toggle_stats()
			else:
				close()
		KEY_R: restart()
		KEY_1, KEY_2, KEY_3, KEY_4: speed = SPEEDS[(event as InputEventKey).keycode - KEY_1]
		KEY_TAB: hud.toggle_stats()
		_: handled = false
	if handled:
		get_viewport().set_input_as_handled()

func _gui_input(event: InputEvent) -> void:
	if data == null:
		return
	if event is InputEventMouseButton:
		var b := event as InputEventMouseButton
		if b.button_index == MOUSE_BUTTON_LEFT:
			_dragging = b.pressed
		elif b.pressed and b.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			if view != View.FREE:
				set_view(View.FREE)
			free_zoom = clampf(free_zoom * (1.15 if b.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0 / 1.15), 0.7, 3.0)
	elif event is InputEventMouseMotion and _dragging:
		if view != View.FREE:
			set_view(View.FREE)
		free_pos -= (event as InputEventMouseMotion).relative / free_zoom
		cam.x = free_pos.x
		cam.y = free_pos.y
