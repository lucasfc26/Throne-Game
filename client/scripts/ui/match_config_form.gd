extends HBoxContainer
## Editor de GameConfig: modelos a esquerda, regras em abas a direita. Usado ao criar partida e na sala.
signal changed

const W := preload("res://scripts/ui/widgets.gd")
const T := preload("res://scripts/ui/match_text.gd")
const TABS := ["Mapa", "Economia", "Tempo", "Eventos", "Vitória"]
const TAB_ICONS := ["map", "gold", "clock", "dice", "trophy"]
const PRESET_ICONS := {"quick": "war", "era": "kingdom", "conquest": "crown"}
const GOLD_STEPS := [1000, 2500, 5000, 10000, 15000, 20000, 30000, 50000, 75000, 100000, 250000, 500000, 1000000]
const POINT_STEPS := [50, 100, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000, 5000, 10000]

var config := {}
## Jogadores ja presentes na sala: o limite nao pode ficar abaixo disso.
var min_players := 2
var _tab := 0
var _preset_box: VBoxContainer
var _saved_box: VBoxContainer
var _tab_bar: TabBar
var _page: VBoxContainer
var _saved: Array = []
var _built := false

static func preset_config(id: String) -> Dictionary:
	return (Game.info("presets", id).get("config", {}) as Dictionary).duplicate(true)

func _ready() -> void:
	add_theme_constant_override("separation", 10)
	if config.is_empty():
		config = preset_config("quick")
	var left := UI.vbox(5)
	left.custom_minimum_size.x = 210
	add_child(left)
	_preset_box = UI.vbox(4)
	left.add_child(_preset_box)
	left.add_child(W.section("Minhas configurações"))
	_saved_box = UI.vbox(3)
	left.add_child(UI.scroll(_saved_box))
	left.add_child(UI.button("Salvar configuração atual", _ask_save, "book" if Art.has("icons", "book") else ""))
	var right := UI.vbox(0)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	add_child(right)
	_tab_bar = TabBar.new()
	_tab_bar.clip_tabs = false
	for i in TABS.size():
		_tab_bar.add_tab(TABS[i], Art.icon(TAB_ICONS[i]) if Art.has("icons", TAB_ICONS[i]) else null)
	_tab_bar.tab_changed.connect(func(i: int) -> void:
		_tab = i
		Sfx.play("page")
		_draw_page())
	right.add_child(_tab_bar)
	var sheet := UI.panel("stone")
	sheet.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right.add_child(sheet)
	_page = UI.vbox(9)
	sheet.add_child(UI.scroll(_page))
	_built = true
	_draw_presets()
	_draw_page()
	_load_saved()

func set_config(value: Dictionary) -> void:
	config = value.duplicate(true)
	if _built:
		_draw_presets()
		_draw_page()
	changed.emit()

func show_tab(index: int) -> void:
	_tab_bar.current_tab = index

## Vazio quando as regras permitem que a partida termine.
func problem() -> String:
	if T.victories(config).is_empty() and int(config.get("rounds", 0)) == 0:
		return "Escolha uma condição de vitória ou um limite de rodadas."
	if int(config.get("maxPlayers", 2)) < min_players:
		return "A sala já tem %d reinos: aumente o limite." % min_players
	var land := 0.0
	for b in config.get("biomes", {}):
		land += float(config.biomes[b])
	return "Escolha pelo menos um tipo de terreno." if land <= 0.0 else ""

func _put(key: String, value: Variant) -> void:
	config[key] = value
	_touched()

func _touched() -> void:
	if config.get("preset") != "custom":
		config["preset"] = "custom"
		_draw_presets()
	changed.emit()

# --- modelos --------------------------------------------------------------------------------------
func _draw_presets() -> void:
	UI.clear(_preset_box)
	for p in Game.catalog.get("presets", []):
		var active: bool = config.get("preset") == p.id
		_preset_box.add_child(_preset_card(p, active))

func _preset_card(p: Dictionary, active: bool) -> Control:
	var card := Button.new()
	card.theme_type_variation = "CardButton"
	card.toggle_mode = true
	card.button_pressed = active
	card.custom_minimum_size = Vector2(210, 60)
	UI.wire(card)
	card.pressed.connect(func() -> void: set_config(p.config))
	var row := UI.hbox(7)
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 6)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var ic := UI.icon(PRESET_ICONS.get(p.id, "scroll"), 32)
	ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(ic)
	var texts := UI.vbox(0)
	texts.alignment = BoxContainer.ALIGNMENT_CENTER
	texts.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	texts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var title := W.bold(str(p.name))
	if active:
		title.add_theme_color_override("font_color", UI.COLORS.title)
	texts.add_child(title)
	var d := UI.paragraph(str(p.description), "small")
	texts.add_child(d)
	row.add_child(texts)
	card.add_child(row)
	return card

func _load_saved() -> void:
	_draw_saved()
	if not Net.is_ready:
		return
	var res: Dictionary = await Net.request("preset.list")
	if is_inside_tree() and res.ok:
		_saved = res.data.get("presets", [])
		_draw_saved()

func _draw_saved() -> void:
	UI.clear(_saved_box)
	if _saved.is_empty():
		var p := UI.paragraph("Ajuste as regras ao seu gosto e salve para usar de novo.", "small")
		p.theme_type_variation = "MutedLabel"
		_saved_box.add_child(p)
	for s in _saved:
		var row := UI.hbox(3)
		var b := UI.button(str(s.name), func() -> void:
			var c: Dictionary = (s.config as Dictionary).duplicate(true)
			c["preset"] = "custom"
			set_config(c), "scroll", "flat")
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.clip_text = true
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(b)
		row.add_child(UI.icon_button("cross", "Excluir esta configuração", func() -> void:
			UI.confirm("Excluir configuração?", "\"%s\" será apagada da sua conta." % s.name, _delete_saved.bind(str(s.id)), true)))
		_saved_box.add_child(row)

func _delete_saved(id: String) -> void:
	var res: Dictionary = await Net.request("preset.delete", {"presetId": id})
	if res.ok:
		UI.toast("Configuração excluída.", "info")
	else:
		UI.toast(res.message, "bad")
	_load_saved()

func _ask_save() -> void:
	var box := UI.vbox(10)
	box.custom_minimum_size.x = 280
	box.add_child(UI.paragraph("Dê um nome para encontrar estas regras depois."))
	var name_field := W.field("Ex.: Guerra de sexta à noite", "", 40)
	box.add_child(name_field)
	var save := func() -> void:
		var n := name_field.text.strip_edges()
		if n.length() < 2:
			UI.toast("O nome precisa de ao menos 2 letras.", "bad")
			return
		var res: Dictionary = await Net.request("preset.save", {"name": n, "config": config})
		if res.ok:
			UI.close_modal()
			UI.toast("Configuração \"%s\" salva." % n, "good")
			_load_saved()
		else:
			UI.toast(res.message, "bad")
	name_field.text_submitted.connect(func(_t: String) -> void: save.call())
	var ok := UI.button("Salvar", save, "", "primary")
	ok.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	ok.custom_minimum_size.x = 110
	box.add_child(ok)
	UI.modal("Salvar configuração", box)
	name_field.grab_focus.call_deferred()

# --- abas -----------------------------------------------------------------------------------------
func _segmented(key: String, names: Dictionary, tips := {}) -> Control:
	var options := []
	for id in names:
		options.append([id, names[id], tips[id]] if tips.has(id) else [id, names[id]])
	var s := W.Segmented.new(options, config.get(key))
	s.changed.connect(func(v: Variant) -> void: _put(key, v))
	return s

func _stepper(key: String, steps: Array, format := Callable(), width := 100) -> Control:
	var s := W.Stepper.new(steps, float(config.get(key, 0)), format, width)
	s.changed.connect(func(v: float) -> void: _put(key, v))
	return s

func _switch(key: String, on_text: String, off_text: String) -> Control:
	var s := W.Segmented.new([[true, on_text], [false, off_text]], bool(config.get(key, false)))
	s.changed.connect(func(v: Variant) -> void: _put(key, v))
	return s

func _draw_page() -> void:
	UI.clear(_page)
	[_page_map, _page_economy, _page_time, _page_events, _page_victory][_tab].call()

func _page_map() -> void:
	_page.add_child(W.row("Reinos", "Jogadores e oponentes da máquina.", _stepper("maxPlayers", range(maxi(2, min_players), 9), func(v: float) -> String: return "%d reinos" % int(v))))
	_page.add_child(W.row("Tamanho do mapa", "Mapas maiores pedem partidas mais longas.", _segmented("mapSize", T.SIZES)))
	_page.add_child(W.row("Névoa de guerra", "Esconde o que seus olhos e espiões não alcançam.", _switch("fog", "Ativa", "Desligada")))
	_page.add_child(W.section("Terrenos: quanto de cada um aparece"))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 18)
	grid.add_theme_constant_override("v_separation", 6)
	for b in T.BIOMES:
		var cell := UI.hbox(6)
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var n := UI.label(T.BIOMES[b])
		n.custom_minimum_size.x = 76
		cell.add_child(n)
		var slider := HSlider.new()
		slider.max_value = 5
		slider.step = 0.5
		slider.value = float(config.biomes.get(b, 0))
		slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		slider.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		slider.custom_minimum_size = Vector2(70, 16)
		var amount := W.muted("")
		amount.custom_minimum_size.x = 48
		var show_amount := func(v: float) -> void:
			amount.text = "Ausente" if v <= 0 else ("Pouco" if v < 2 else ("Médio" if v < 3.5 else "Muito"))
		show_amount.call(slider.value)
		slider.value_changed.connect(func(v: float) -> void:
			config.biomes[b] = v
			show_amount.call(v)
			_touched())
		cell.add_child(slider)
		cell.add_child(amount)
		grid.add_child(cell)
	_page.add_child(grid)
	var seed_field := W.field("Sorteada", str(config.get("seed", "")), 40)
	seed_field.custom_minimum_size.x = 170
	seed_field.text_changed.connect(func(t: String) -> void:
		config["seed"] = t.strip_edges()
		changed.emit())
	_page.add_child(W.row("Semente", "A mesma semente repete o mesmo mapa.", seed_field))

func _page_economy() -> void:
	_page.add_child(W.row("Recursos iniciais", "O que há nos armazéns no primeiro dia.", _segmented("startResources", T.START)))
	var steps := []
	for i in range(2, 13):
		steps.append(i * 0.25)
	_page.add_child(W.row("Ritmo do reino", "Acelera obras, marchas e produção.", _stepper("pace", steps, T.pace)))

func _page_time() -> void:
	_page.add_child(W.row("Rodadas", "Ao fim, vence o reino de maior prestígio.", _stepper("rounds", [0, 5, 10, 15, 18, 20, 25, 30, 35, 40, 50, 60, 80, 100, 150, 200], T.rounds)))
	_page.add_child(W.row("Planejamento", "Tempo para dar ordens. Sem limite, a rodada avança quando todos confirmam.", _stepper("planningSeconds", [0, 30, 60, 90, 120, 180, 300, 600], T.seconds)))
	_page.add_child(W.row("Diplomacia separada", "Uma janela só para negociar, com as ordens já trancadas.", _stepper("diplomacySeconds", [0, 30, 60, 90, 120, 180, 300], func(v: float) -> String: return "Sem janela" if v <= 0 else T.seconds(v))))
	_page.add_child(W.section("Jogadores ausentes"))
	_page.add_child(W.row("Quem não confirmar", "O que acontece quando o tempo acaba.", _segmented("afkPolicy", T.AFK, {
		"defensive": "Mantém as ordens dadas e põe os exércitos em defesa.", "keep": "Mantém apenas as ordens já dadas.", "discard": "Ignora as ordens de quem não confirmou."})))
	_page.add_child(W.row("Quem abandonar", "A máquina pode assumir o trono vago.", _switch("botReplace", "Máquina assume", "Reino inerte")))

func _page_events() -> void:
	_page.add_child(W.row("Frequência", "Festivais, secas, pragas, revoltas e dragões.", _segmented("eventFrequency", T.FREQUENCY)))
	_page.add_child(W.row("Intensidade", "Quão fundo cada evento marca os reinos.", _segmented("eventIntensity", T.INTENSITY)))
	_page.add_child(W.row("Territórios neutros", "Força das guarnições que protegem terras sem rei.", _segmented("neutrals", T.NEUTRALS)))

func _page_victory() -> void:
	var intro := UI.paragraph("O primeiro reino a cumprir qualquer condição marcada vence.")
	intro.theme_type_variation = "MutedLabel"
	_page.add_child(intro)
	_victory("military", "Dominação militar", "Eliminar ou submeter todos os rivais.")
	_victory("territorial", "Domínio territorial", "Controlar uma parte do mapa.", "territorialPercent", range(20, 101, 5), func(v: float) -> String: return "%d%%" % int(v))
	_victory("economic", "Riqueza", "Acumular ouro no tesouro.", "economicGold", GOLD_STEPS, func(v: float) -> String: return T.grouped(v) + " ouro")
	_victory("diplomatic", "Diplomacia", "Reunir influência entre as cortes.", "diplomaticInfluence", POINT_STEPS, T.grouped)
	_victory("prestige", "Prestígio", "Tornar-se o reino mais admirado.", "prestigePoints", POINT_STEPS, T.grouped)
	_victory("wonder", "Maravilha", "Concluir grandes obras.", "wonderCount", [1, 2, 3], func(v: float) -> String: return "1 obra" if int(v) == 1 else "%d obras" % int(v))
	_victory("survival", "Sobrevivência", "Ser o último trono de pé.")

func _victory(key: String, title: String, hint: String, goal := "", steps: Array = [], format := Callable()) -> void:
	var v: Dictionary = config.victory
	var row := UI.hbox(8)
	var c := W.check(title, bool(v.get(key, false)))
	c.custom_minimum_size.x = 140
	row.add_child(c)
	var h := UI.paragraph(hint)
	h.theme_type_variation = "MutedLabel"
	h.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(h)
	var stepper: Control = null
	if goal != "":
		stepper = W.Stepper.new(steps, float(v.get(goal, 0)), format, 92)
		stepper.connect("changed", func(value: float) -> void:
			v[goal] = value
			_touched())
		stepper.modulate.a = 1.0 if c.button_pressed else 0.35
		row.add_child(stepper)
	else:
		var pad := Control.new()
		pad.custom_minimum_size = Vector2(0, 22)
		row.add_child(pad)
	c.toggled.connect(func(on: bool) -> void:
		v[key] = on
		if stepper:
			stepper.modulate.a = 1.0 if on else 0.35
		_touched())
	_page.add_child(row)
