extends RefCounted
## Pecas visuais repetidas pelos paineis da partida, montadas sobre UI.* e Art.*.
const RELATION := {"self": "Você", "neutral": "Neutro", "war": "Em guerra", "peace": "Paz", "non_aggression": "Não agressão", "alliance": "Aliança", "vassal": "Seu vassalo", "overlord": "Seu suserano"}
const RELATION_COLOR := {"self": "gold", "neutral": "text2", "war": "bad_text", "peace": "good_text", "non_aggression": "good_text", "alliance": "good_text", "vassal": "gold", "overlord": "gold"}
const RELATION_ICON := {"war": "war", "peace": "peace", "alliance": "alliance", "non_aggression": "shield", "vassal": "crown", "overlord": "crown", "neutral": "diplomacy", "self": "crown"}
const CATEGORIES := [["admin", "Administração", "castle"], ["economy", "Economia", "gold"], ["military", "Militar", "sword"], ["defense", "Defesa", "shield"], ["social", "Social", "population"], ["special", "Especial", "arcane"]]
const MODES := [["attack", "Atacar"], ["move", "Mover"], ["ambush", "Emboscar"], ["reinforce", "Reforçar"]]
const MODE_NAMES := {"hold": "Acampado", "move": "Em marcha", "attack": "Atacando", "ambush": "Emboscada", "reinforce": "Reforço"}
const STATUS := {"ready": "Pronto", "wounded": "Ferido", "captured": "Capturado", "dead": "Morto"}
const MILITARY := {"fraco": "Fraco", "mediano": "Mediano", "forte": "Forte", "temivel": "Temível", "?": "Desconhecida"}
const POSTS := [["outer", "Campo", "Combatem fora das muralhas"], ["walls", "Muralhas", "Atiradores e lanceiros no adarve"], ["keep", "Torre central", "Última linha, protege o castelo"], ["reserve", "Reserva", "Entra em combate quando a linha cede"]]
const RES := ["gold", "wood", "stone", "iron", "food", "arcane", "influence"]
const BATTLE_KIND := {"field": "Batalha campal", "siege": "Cerco", "interception": "Interceptação", "ambush": "Emboscada", "dungeon": "Masmorra", "rebellion": "Rebelião"}

const ALIAS := {"sword": "sword_attack", "shield": "shield_defense", "hp": "heart", "dungeon": "skull", "unrest": "happiness", "build": "hammer", "recruit": "army", "strategy": "strategy_balanced",
	"forecast": "economy", "mine": "iron", "march": "army", "heal": "wound", "hourglass": "clock", "spy": "espionage", "torch": "exploration", "field": "flag", "walls": "strategy_hold", "castle": "kingdom",
	"reserve": "tent", "reinforce": "shield_defense", "hunger": "food", "siege": "strategy_prolonged_siege", "clash": "war", "event": "bell", "clear": "sun", "rain_w": "rain", "fog_w": "fog_weather", "snow_w": "snow_weather",
	"history": "scroll", "artifact": "trophy", "victory": "trophy", "growth": "arrow_up", "orders": "scroll"}

static func grouped(v: Variant) -> String:
	var n := roundi(float(v)) if v != null else 0
	var s := str(absi(n))
	var out := ""
	while s.length() > 3:
		out = "." + s.right(3) + out
		s = s.left(-3)
	return ("-" if n < 0 else "") + s + out

## Forma curta para a barra do topo
static func short(v: Variant) -> String:
	var n := float(v) if v != null else 0.0
	if absf(n) >= 1000000.0:
		return ("%.1fM" % (n / 1000000.0)).replace(".", ",")
	if absf(n) >= 10000.0:
		return ("%.1fk" % (n / 1000.0)).replace(".", ",").replace(",0k", "k")
	return grouped(floorf(n))

static func signed(v: Variant) -> String:
	var n := float(v) if v != null else 0.0
	if absf(n) > 0.0 and absf(n) < 9.95 and absf(n - roundf(n)) > 0.05:
		return ("%+.1f" % n).replace(".", ",")
	return ("+" if n > 0.0 else "") + grouped(n)

static func decimal(v: Variant, digits := 1) -> String:
	return ("%.*f" % [digits, float(v)]).replace(".", ",")

static func percent(v: Variant) -> String:
	return "%d%%" % roundi(float(v) * 100.0)

static func rounds(n: Variant) -> String:
	return "1 rodada" if int(n) == 1 else "%d rodadas" % int(n)

static func tone_color(v: float) -> Color:
	return UI.COLORS.good_text if v > 0.0 else (UI.COLORS.bad_text if v < 0.0 else UI.COLORS.text2)

static func name_of(group: String, id: Variant) -> String:
	return str(Game.info(group, id).get("name", id))

static func ic(id: String, fallback := "scroll") -> String:
	if Art.has("icons", id):
		return id
	if ALIAS.has(id):
		return str(ALIAS[id])
	return fallback if Art.has("icons", fallback) else str(ALIAS.get(fallback, "scroll"))

## UI.button aceitando os nomes curtos de icone daqui
static func button(value: String, on_press := Callable(), icon_id := "", kind := "normal") -> Button:
	return UI.button(value, on_press, ic(icon_id) if icon_id != "" else "", kind)

static func icon(id: String, size := 16, tooltip := "", fallback := "scroll") -> TextureRect:
	var t: TextureRect = UI.icon(ic(id, fallback), size)
	if tooltip != "":
		UI.tip(t, tooltip)
	return t

static func text(value: String, color: Color = UI.COLORS.ivory, kind := "body") -> Label:
	var l: Label = UI.label(value, kind, color)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return l

static func bold(value: String, color: Color = UI.COLORS.ivory) -> Label:
	var l := text(value, color)
	l.theme_type_variation = "BoldLabel"
	return l

static func muted(value: String) -> Label:
	return text(value, UI.COLORS.text2)

## Rotulo que encolhe com reticencias em vez de empurrar os vizinhos
static func clipped(value: String, color: Color = UI.COLORS.ivory, strong := false) -> Label:
	var l := bold(value, color) if strong else text(value, color)
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	l.clip_text = true
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.mouse_filter = Control.MOUSE_FILTER_PASS
	l.tooltip_text = value
	return l

static func para(value: String, color: Color = UI.COLORS.ivory, kind := "body") -> Label:
	return UI.paragraph(value, kind, color, 20.0)

static func section(title: String, icon_id := "") -> HBoxContainer:
	var h: HBoxContainer = UI.hbox(5)
	if icon_id != "":
		h.add_child(icon(icon_id))
	h.add_child(bold(title, UI.COLORS.title))
	var line := HSeparator.new()
	line.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	line.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(line)
	return h

static func kv(key: String, value: String, color: Color = UI.COLORS.ivory, tooltip := "", icon_id := "") -> HBoxContainer:
	var h: HBoxContainer = UI.hbox(4)
	h.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if icon_id != "":
		h.add_child(icon(icon_id))
	var k := clipped(key, UI.COLORS.text2)
	h.add_child(k)
	h.add_child(bold(value, color))
	if tooltip != "":
		h.mouse_filter = Control.MOUSE_FILTER_PASS
		k.tooltip_text = ""
		UI.tip(h, tooltip)
	return h

static func chip(icon_id: String, value: String, tooltip := "", color: Color = UI.COLORS.ivory) -> HBoxContainer:
	var h: HBoxContainer = UI.hbox(2)
	h.add_child(icon(icon_id))
	h.add_child(text(value, color))
	h.mouse_filter = Control.MOUSE_FILTER_PASS
	if tooltip != "":
		UI.tip(h, tooltip)
	return h

static func card(kind := "dark") -> Array:
	var p: PanelContainer = UI.panel(kind)
	p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var v: VBoxContainer = UI.vbox(3)
	p.add_child(v)
	return [p, v]

static func reason(value: String) -> HBoxContainer:
	var h: HBoxContainer = UI.hbox(3)
	h.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(icon("lock", 16, "", "warning"))
	h.add_child(para(value, UI.COLORS.bad_text))
	return h

## Botoes de aba em linha. items = [[id, texto, icone?], ...]
static func tabs(items: Array, current: String, on_pick: Callable, only_icons := false) -> HBoxContainer:
	var h: HBoxContainer = UI.hbox(2)
	for it in items:
		var id := str(it[0])
		var b: Button
		if only_icons:
			b = UI.icon_button(ic(str(it[2])), str(it[1]))
		else:
			b = UI.button(str(it[1]))
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if not only_icons:
			var on := id == current
			for s in ["normal", "hover", "pressed"]:
				b.add_theme_stylebox_override(s, _tab_style("tab_selected" if on else ("tab_hovered" if s == "hover" else "tab_unselected")))
			b.add_theme_color_override("font_color", UI.COLORS.title if on else UI.COLORS.text2)
		elif id == current:
			b.add_theme_stylebox_override("normal", UI.theme.get_stylebox("pressed", "SlotButton"))
		b.pressed.connect(func() -> void: on_pick.call(id))
		h.add_child(b)
	return h

static func _tab_style(id: String) -> StyleBox:
	var s: StyleBox = UI.theme.get_stylebox(id, "TabBar").duplicate()
	s.content_margin_left = 5
	s.content_margin_right = 5
	return s

static func option(items: Array, selected: String, on_pick: Callable, min_width := 90) -> OptionButton:
	var o := OptionButton.new()
	o.custom_minimum_size = Vector2(min_width, 22)
	o.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	o.clip_text = true
	o.fit_to_longest_item = false
	UI.wire(o)
	for i in items.size():
		o.add_item(str(items[i][1]), i)
		o.set_item_metadata(i, str(items[i][0]))
		if items[i].size() > 2:
			o.set_item_tooltip(i, str(items[i][2]))
		if str(items[i][0]) == selected:
			o.select(i)
	o.item_selected.connect(func(i: int) -> void: on_pick.call(str(o.get_item_metadata(i))))
	return o

static func catalog_options(group: String) -> Array:
	var out := []
	for e in Game.catalog.get(group, []):
		out.append([e.id, e.name, e.get("desc", "")])
	return out

static func slider(minimum: float, maximum: float, value: float, on_change: Callable, step := 1.0) -> HSlider:
	var s := HSlider.new()
	s.min_value = minimum
	s.max_value = maxf(maximum, minimum + step)
	s.step = step
	s.value = value
	s.editable = maximum > minimum
	s.custom_minimum_size = Vector2(60, 20)
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	s.value_changed.connect(on_change)
	return s

## Moldura quadrada com um sprite animado apoiado no chao
static func figure(group: String, id: String, color: Color, box := Vector2(36, 36), anim := "idle", tooltip := "", scale := 1) -> Control:
	var c := Control.new()
	c.custom_minimum_size = box
	c.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	c.clip_contents = true
	c.mouse_filter = Control.MOUSE_FILTER_PASS
	if tooltip != "":
		UI.tip(c, tooltip)
	var s: AnimatedSprite2D = Art.sprite(group, id, color, anim)
	s.scale = Vector2(scale, scale)
	s.position = Vector2(roundf(box.x * 0.5), box.y - 3.0)
	c.add_child(s)
	return c

static func building(id: String, level: int, box := Vector2(44, 40), state := "idle0", color := Color("#8E9194"), tooltip := "") -> TextureRect:
	var t := TextureRect.new()
	t.texture = Art.building(id, maxi(1, level), state)
	t.custom_minimum_size = box
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	t.material = Art.team_material(color)
	t.mouse_filter = Control.MOUSE_FILTER_PASS
	if tooltip != "":
		UI.tip(t, tooltip)
	return t

## Coluna de uma folha simples de construcao (vila, obra, acampamento)
static func sheet(id: String, column: int) -> Texture2D:
	var e: Dictionary = Art.manifest.buildings.get(id, {})
	if e.is_empty():
		return Art.building(id)
	return Art.region(e.file, Rect2(clampi(column, 0, int(e.get("cols", 1)) - 1) * float(e.w), 0, e.w, e.h))

static func portrait(index: int, size := 48) -> PanelContainer:
	var p := PanelContainer.new()
	p.theme_type_variation = "SlotPanel"
	p.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	p.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	var t := TextureRect.new()
	t.texture = Art.portrait(index)
	t.custom_minimum_size = Vector2(size, size)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.mouse_filter = Control.MOUSE_FILTER_PASS
	p.add_child(t)
	return p

static func emblem(k: Dictionary, side := 20) -> Control:
	var path := "res://scripts/ui/emblem_badge.gd"
	if ResourceLoader.exists(path):
		var b: Control = (load(path) as GDScript).new()
		b.setup(str(k.get("emblem", "lion")), Game.color_of(k.get("color")), side)
		return b
	return icon("emblem_" + str(k.get("emblem", "lion")), side)

## Unidades com contagem em fluxo; total == 0 mostra 'empty'
static func units_flow(units: Variant, color: Color, empty := "Nenhuma tropa.") -> Control:
	var flow := HFlowContainer.new()
	flow.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	flow.add_theme_constant_override("h_separation", 3)
	flow.add_theme_constant_override("v_separation", 3)
	var any := false
	if units is Dictionary:
		for id in units:
			if int(units[id]) <= 0:
				continue
			any = true
			var info := Game.info("units", id)
			var p := PanelContainer.new()
			p.theme_type_variation = "SlotPanel"
			var v: VBoxContainer = UI.vbox(0)
			v.mouse_filter = Control.MOUSE_FILTER_IGNORE
			v.add_child(figure("units", str(id), color, Vector2(36, 32)))
			var l := bold(short(units[id]))
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			v.add_child(l)
			p.add_child(v)
			UI.tip(p, "%s: %s\n%s" % [info.get("plural", info.name), grouped(units[id]), info.get("desc", "")])
			flow.add_child(p)
	if not any:
		return muted(empty)
	return flow

static func count(units: Variant) -> int:
	var n := 0
	if units is Dictionary:
		for id in units:
			n += int(units[id])
	return n

static func resources_flow(res: Dictionary, as_signed := false, suffix := "") -> HFlowContainer:
	var flow := HFlowContainer.new()
	flow.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	flow.add_theme_constant_override("h_separation", 8)
	for id in RES:
		var v := float(res.get(id, 0)) if res.get(id) != null else 0.0
		if absf(v) < 0.05:
			continue
		flow.add_child(chip(id, (signed(v) if as_signed else grouped(v)) + suffix, name_of("resources", id), tone_color(v) if as_signed else UI.COLORS.ivory))
	return flow

static func pips(level: int, maximum: int) -> HBoxContainer:
	var h: HBoxContainer = UI.hbox(1)
	h.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	for i in maximum:
		var r := ColorRect.new()
		r.custom_minimum_size = Vector2(5, 5)
		r.color = UI.COLORS.gold if i < level else Color("#0F1522")
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_child(r)
	return h

## Ordens pendentes que casam com o filtro {tipo, campo: valor}
static func pending(filter: Dictionary) -> Array:
	return Game.view.get("orders", []).filter(func(o: Dictionary) -> bool:
		for k in filter:
			if str(o.order.get(k, "")) != str(filter[k]) and not (o.order.get(k) is float and int(o.order.get(k)) == int(filter[k])):
				return false
		return true)
