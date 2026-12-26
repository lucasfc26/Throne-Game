extends Node
## Preferencias locais (user://settings.cfg). Nunca guarda senha; o token de sessao fica em secao propria.
signal changed(key: String)

const PATH := "user://settings.cfg"
const DEFAULTS := {
	"server_url": "http://127.0.0.1:8787", "player_name": "",
	"volume_master": 0.8, "volume_music": 0.6, "volume_sfx": 0.8, "volume_ambience": 0.6,
	"fullscreen": false, "battle_autoplay": true, "reduce_flashes": false, "guide_done": false, "session_token": "",
}
var _values := DEFAULTS.duplicate()

func _enter_tree() -> void:
	var cfg := ConfigFile.new()
	# --profile=nome permite abrir dois clientes na mesma maquina com sessoes separadas
	if cfg.load(_path()) == OK:
		for key in DEFAULTS:
			_values[key] = cfg.get_value("settings", key, DEFAULTS[key])
	var server := arg("server")
	if server != "":
		_values["server_url"] = server
	elif OS.get_environment("MASEL_LAUNCH_TOKEN") != "":
		_values["server_url"] = "https://games.maselcorp.com.br/throne"

func arg(name: String) -> String:
	for a in OS.get_cmdline_user_args() + OS.get_cmdline_args():
		if a.begins_with("--%s=" % name):
			return a.split("=", true, 1)[1]
	return ""

func _path() -> String:
	var profile := arg("profile")
	return PATH if profile == "" else "user://settings_%s.cfg" % profile.validate_filename()

func get_value(key: String) -> Variant:
	return _values.get(key, DEFAULTS.get(key))

func set_value(key: String, value: Variant) -> void:
	_values[key] = value
	var cfg := ConfigFile.new()
	for k in _values:
		cfg.set_value("settings", k, _values[k])
	cfg.save(_path())
	changed.emit(key)
