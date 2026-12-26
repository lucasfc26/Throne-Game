extends AnimatedSprite2D
## Morador ou soldado que passeia por uma rua, para, conversa e segue.
var from := 20.0
var to := 620.0
var speed := 12.0
var _dir := 1.0
var _pause := 0.0

func start(line_from: float, line_to: float, pace: float) -> void:
	from = line_from
	to = line_to
	speed = pace
	_dir = 1.0 if randf() < 0.5 else -1.0
	position.x = randf_range(from, to)
	speed_scale = randf_range(0.85, 1.15)
	_go(true)

func _go(walking: bool) -> void:
	var anim := "walk" if walking else "idle"
	if sprite_frames.has_animation(anim):
		play(anim)
	scale.x = _dir

func _process(delta: float) -> void:
	if _pause > 0.0:
		_pause -= delta
		if _pause <= 0.0:
			if randf() < 0.4:
				_dir = -_dir
			_go(true)
		return
	position.x += _dir * speed * delta
	if position.x < from or position.x > to:
		_dir = 1.0 if position.x < from else -1.0
		_go(true)
	elif randf() < delta * 0.09:
		_pause = randf_range(1.0, 4.5)
		_go(false)
