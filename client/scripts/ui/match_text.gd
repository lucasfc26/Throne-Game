extends RefCounted
## Nomes e resumos em portugues das opcoes de GameConfigSchema (shared/src/config.ts).
const SIZES := {"small": "Pequeno", "medium": "Médio", "large": "Grande"}
const START := {"low": "Escassos", "normal": "Normais", "high": "Fartos"}
const NEUTRALS := {"none": "Nenhum", "weak": "Fracos", "normal": "Normais", "strong": "Fortes"}
const FREQUENCY := {"off": "Desligados", "low": "Raros", "normal": "Normais", "high": "Frequentes"}
const INTENSITY := {"mild": "Branda", "normal": "Normal", "severe": "Severa"}
const AFK := {"defensive": "Defender", "keep": "Manter ordens", "discard": "Descartar ordens"}
const BOTS := {"easy": "Fácil", "normal": "Normal", "hard": "Difícil"}
const BIOMES := {"plains": "Planícies", "forest": "Florestas", "mountains": "Montanhas", "swamp": "Pântanos", "desert": "Desertos", "snow": "Terras nevadas"}

static func rounds(n: float) -> String:
	return "Sem limite" if n <= 0 else "%d rodadas" % int(n)

static func seconds(n: float) -> String:
	if n <= 0:
		return "Sem limite"
	var s := int(n)
	if s < 60:
		return "%d s" % s
	return "%d min" % (s / 60) if s % 60 == 0 else "%d min %02d s" % [s / 60, s % 60]

static func pace(n: float) -> String:
	return ("%.2f" % n).trim_suffix("0").trim_suffix("0").trim_suffix(".").replace(".", ",") + "x"

static func grouped(n: float) -> String:
	var s := str(int(n))
	var out := ""
	while s.length() > 3:
		out = "." + s.right(3) + out
		s = s.left(-3)
	return s + out

static func preset_name(id: String) -> String:
	if id == "custom":
		return "Personalizada"
	return str(Game.info("presets", id).get("name", id))

static func victories(config: Dictionary) -> Array[String]:
	var v: Dictionary = config.get("victory", {})
	var out: Array[String] = []
	if v.get("military", false):
		out.append("Dominação militar")
	if v.get("territorial", false):
		out.append("%d%% dos territórios" % int(v.get("territorialPercent", 60)))
	if v.get("economic", false):
		out.append("%s de ouro" % grouped(v.get("economicGold", 0)))
	if v.get("diplomatic", false):
		out.append("%s de influência" % grouped(v.get("diplomaticInfluence", 0)))
	if v.get("prestige", false):
		out.append("%s de prestígio" % grouped(v.get("prestigePoints", 0)))
	if v.get("wonder", false):
		var n := int(v.get("wonderCount", 1))
		out.append("%d maravilha%s" % [n, "" if n == 1 else "s"])
	if v.get("survival", false):
		out.append("Último reino de pé")
	return out

## Pares [icone, titulo, valor] para o resumo das regras.
static func summary(c: Dictionary) -> Array:
	var frequency := str(c.get("eventFrequency", "normal"))
	return [
		["map", "Mapa", "%s, até %d reinos" % [SIZES.get(c.get("mapSize"), "?"), int(c.get("maxPlayers", 4))]],
		["hourglass", "Duração", rounds(c.get("rounds", 0))],
		["hourglass", "Planejamento", seconds(c.get("planningSeconds", 0))],
		["gold", "Recursos", START.get(c.get("startResources"), "?")],
		["hammer", "Ritmo", pace(float(c.get("pace", 1)))],
		["fog", "Névoa", "Ativa" if c.get("fog", true) else "Desligada"],
		["sword", "Neutros", NEUTRALS.get(c.get("neutrals"), "?")],
		["event", "Eventos", FREQUENCY.get(frequency, "?") if frequency == "off" or c.get("eventIntensity") == "normal" else "%s, força %s" % [FREQUENCY.get(frequency, "?"), str(INTENSITY.get(c.get("eventIntensity"), "?")).to_lower()]],
	]
