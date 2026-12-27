extends Node
## Preferencias locais (user://settings.cfg). Nunca guarda senha; o token de sessao fica em secao propria.
signal changed(key: String)

const PATH := "user://settings.cfg"
## Todos jogam no servidor oficial. O endereço não é uma preferência: ver server_url().
const OFFICIAL_SERVER := "https://games.maselcorp.com.br/throne"
const DEV_SERVER := "http://127.0.0.1:8787"
const DEFAULTS := {
	"player_name": "",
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

## Editor e executável de teste. O jogo distribuído nunca entra aqui.
func is_dev() -> bool:
	return OS.has_feature("editor") or OS.has_feature("e2e")

## Só o desenvolvimento troca de servidor, com --server=endereço.
func server_url() -> String:
	if not is_dev():
		return OFFICIAL_SERVER
	var other := arg("server").strip_edges().trim_suffix("/")
	return other if other != "" else DEV_SERVER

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
