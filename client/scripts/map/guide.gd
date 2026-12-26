extends PanelContainer
## Conselheiro da primeira partida. Acompanha a partida real sem travar nada: cada licao termina quando
## o servidor confirma que a acao foi feita, e "Mostrar" abre o painel certo.
const Kit := preload("res://scripts/panels/kit.gd")
const Hud := preload("res://scripts/map/hud.gd")
const WIDTH := 216.0
const STEPS := [
	{"id": "welcome", "who": "advisor_diplomacy", "title": "Majestade!", "text": "Sou seu conselho. Todos os reinos planejam ao mesmo tempo, em segredo. Ao fim da rodada, as ordens de todos acontecem juntas.", "next": "Vamos lá"},
	{"id": "resources", "who": "advisor_economy", "title": "O tesouro", "text": "Aqui estão seus recursos e quanto muda por rodada. Vermelho avisa que vai faltar. Clique em um deles para ver de onde vem.", "next": "Entendi"},
	{"id": "build", "who": "advisor_economy", "title": "Erga algo", "text": "Mande construir uma obra. Fazenda e serraria sustentam o começo; o mercado traz ouro.", "wait": "Dê uma ordem de construção."},
	{"id": "recruit", "who": "advisor_war", "title": "Chame às armas", "text": "Recrute uma tropa. Cada soldado sai da população: cidade esvaziada rende menos e demora a crescer.", "wait": "Dê uma ordem de recrutamento."},
	{"id": "march", "who": "advisor_war", "title": "Amplie o reino", "text": "Escolhi uma terra sem dono aqui perto. Defina as tropas, confira a chance de vitória e envie a marcha.", "wait": "Envie um exército."},
	{"id": "confirm", "who": "advisor_diplomacy", "title": "Encerre a rodada", "text": "Suas ordens ficam em Ordens, e ainda dá para cancelar. Quando estiver satisfeito, confirme a rodada.", "wait": "Confirme a rodada."},
	{"id": "report", "who": "advisor_war", "title": "O que aconteceu", "text": "Cada rodada traz um relatório. As batalhas ficam guardadas em Menu, Relatórios e batalhas, para rever quando quiser.", "next": "Entendi"},
	{"id": "goal", "who": "advisor_arcane", "title": "Como vencer", "text": "", "next": "Ao trono!"},
]
var screen: Node
var step := -1
var _start_round := 0
var _ring := Control.new()
var _box: VBoxContainer
var _poll := 0.0

func begin(owner_screen: Node) -> void:
	screen = owner_screen
	theme_type_variation = "WoodPanel"
	custom_minimum_size.x = WIDTH
	mouse_filter = Control.MOUSE_FILTER_STOP
	_start_round = int(Game.view.round)
	_ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ring.z_index = 40
	_ring.draw.connect(_draw_ring)
	screen._root.add_child(_ring)
	_ring.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	tree_exiting.connect(_ring.queue_free)
	_box = UI.vbox(5)
	add_child(_box)
	go(0)

func current() -> String:
	return str(STEPS[step].id) if step >= 0 and step < STEPS.size() else ""

func go(index: int) -> void:
	step = index
	while current() in ["build", "recruit", "march", "confirm"] and is_done():
		step += 1
	if step >= STEPS.size():
		finish()
		return
	_build()
	place()

## Guarda a escolha: o conselho so volta se for chamado pelo menu.
func finish() -> void:
	Settings.set_value("guide_done", true)
	screen.guide = null
	queue_free()

func is_done() -> bool:
	match current():
		"build":
			return not Kit.pending({"type": "build"}).is_empty() or _moved_on()
		"recruit":
			return not Kit.pending({"type": "recruit"}).is_empty() or _moved_on()
		"march":
			return _frontier() < 0 or not Kit.pending({"type": "march"}).is_empty() or Game.view.armies.any(func(a: Dictionary) -> bool: return a.mine) or _moved_on()
		"confirm":
			return _moved_on()
	return false

func _moved_on() -> bool:
	return int(Game.view.get("round", 0)) > _start_round

## Terra sem dono, a vista e vizinha da capital
func _frontier() -> int:
	var home := Game.territory(int(Game.me().get("capitalId", -1)))
	for n in home.get("neighbors", []):
		var t := Game.territory(int(n))
		if t.get("ownerId") == null and t.get("vis") == "visible" and t.get("biome") != null:
			return int(n)
	return -1

func show_me() -> void:
	match current():
		"build":
			screen.open_panel("buildings")
		"recruit":
			screen.close_drawer(false)
			screen.open_territory(int(Game.me().capitalId), "troops")
		"march":
			var id := _frontier()
			screen.close_side()
			screen.map_view.focus(id)
			screen.open_panel("army", {"tab": "march", "to": id})
		"confirm":
			screen.close_drawer(false)
			screen.close_side()
			screen.open_panel("orders")

func _goal_text() -> String:
	var names: Array = Game.view.victory.map(func(v: Dictionary) -> String: return str(v.name).to_lower())
	var limit := int(Game.view.config.get("rounds", 0))
	var out := ""
	if not names.is_empty():
		out = "Vence quem chegar primeiro a: %s. " % ", ".join(names)
	if limit > 0:
		out += "Se ninguém chegar até a rodada %d, vence a maior pontuação. " % limit
	return out + "O painel Reino mostra seu progresso. Boa sorte!"

func _build() -> void:
	UI.clear(_box)
	var s: Dictionary = STEPS[step]
	var head: HBoxContainer = UI.hbox(5)
	head.add_child(Kit.figure("characters", s.who, Game.color_of(Game.me().get("color")), Vector2(34, 38)))
	var words: VBoxContainer = UI.vbox(0)
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var title := Kit.clipped(s.title, UI.COLORS.title, true)
	words.add_child(title)
	words.add_child(Kit.muted("Lição %d de %d" % [step + 1, STEPS.size()]))
	head.add_child(words)
	head.add_child(UI.close_button(finish))
	_box.add_child(head)
	_box.add_child(UI.paragraph(_goal_text() if s.id == "goal" else s.text, "body", UI.COLORS.ivory, WIDTH - 20.0))
	var row: HBoxContainer = UI.hbox(5)
	if s.has("next"):
		var b := Kit.button(s.next, func() -> void: go(step + 1), "check", "primary")
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(b)
	else:
		_box.add_child(Kit.para(s.wait, UI.COLORS.gold))
		var show_button := Kit.button("Mostrar", show_me, "eye", "primary")
		show_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(show_button)
		row.add_child(Kit.button("Pular", func() -> void: go(step + 1)))
	_box.add_child(row)
	for b in find_children("*", "Button", true, false):
		(b as Button).focus_mode = Control.FOCUS_NONE # a barra de espaco continua confirmando a rodada
	reset_size()

## Canto livre entre a gaveta da esquerda e o painel da direita. Sem espaco, o conselho espera calado.
func place() -> void:
	var v: Vector2 = screen._root.size
	var left: float = Hud.RAIL_W + 4.0
	var right: float = v.x - 4.0
	var bottom: float = v.y - Hud.BOTTOM_H - 4.0
	if screen._drawer != null:
		if screen._drawer_id in screen.CORNER:
			right = minf(right, screen._drawer.position.x - 4.0)
		else:
			left = screen._drawer.position.x + screen._drawer.size.x + 2.0
	if screen._side != null:
		right = minf(right, screen._side.position.x - 4.0)
	if screen._chat != null and screen._chat.visible:
		right = minf(right, screen._chat.position.x - 4.0)
	var busy: bool = screen._reporting or screen._city != null or screen._drawer_id in screen.CENTERED or screen._pick.is_valid() or str(Game.phase.get("phase", "planning")) != "planning"
	# entre confirmar e o relatorio da rodada nao ha o que ensinar
	busy = busy or (current() == "report" and not _moved_on()) or (current() == "confirm" and bool(Game.view.confirmed))
	visible = not busy and right - left >= WIDTH
	reset_size()
	position = Vector2(right - size.x, bottom - size.y).round()

func _process(delta: float) -> void:
	_ring.visible = visible
	_ring.queue_redraw()
	if Game.view.is_empty():
		return
	place() # o texto so conhece sua altura um quadro depois; acompanhar a cada quadro evita o salto
	_poll -= delta
	if _poll > 0.0:
		return
	_poll = 0.15
	if is_done():
		Sfx.play("coin")
		go(step + 1)

func _targets() -> Array:
	var hud: Node = screen.hud
	match current():
		"resources":
			return hud._resources.values().map(func(r: Array) -> Control: return r[0])
		"build":
			return [hud._rail_buttons["buildings"][0]] if screen._drawer == null else []
		"march":
			return [hud._rail_buttons["army"][0]] if screen._drawer == null else []
		"confirm":
			return [hud._confirm]
		"goal":
			return [hud._rail_buttons["kingdom"][0]] if screen._drawer == null else []
	return []

func _draw_ring() -> void:
	var list := _targets()
	if list.is_empty():
		return
	var area: Rect2 = (list[0] as Control).get_global_rect()
	for c: Control in list:
		area = area.merge(c.get_global_rect())
	var pulse := 0.5 + 0.5 * sin(Time.get_ticks_msec() / 260.0)
	area = area.grow(roundf(pulse)).intersection(Rect2(Vector2(1, 1), _ring.size - Vector2(2, 2)))
	_ring.draw_rect(area.grow(1), Color("#1A1420"), false, 1.0)
	_ring.draw_rect(area, UI.COLORS.gold.lerp(Color.WHITE, pulse * 0.5), false, 1.0)
