extends "res://scripts/panels/base.gd"
## Relatorio da rodada: acontecimentos por fase, renda, batalhas (Assistir) e o arquivo das rodadas anteriores.
const PHASES := {"economy": ["Economia", "economy"], "espionage": ["Espionagem", "espionage"], "movement": ["Movimentos", "army"], "resolution": ["Batalhas", "war"], "consequences": ["Consequências", "event"]}
var report := {}
var tab := "report"
var round_shown := 0
var _battles: Array = []
var _loaded := false

func _init() -> void:
	super()
	icon_id = "scroll"
	wanted_width = 680

func opened() -> void:
	report = args.get("report", Game.last_report)
	tab = str(args.get("tab", "report"))
	round_shown = int(report.get("round", maxi(1, int(Game.view.get("round", 1)) - 1)))
	if tab == "battles":
		_load_battles()

func header() -> Control:
	title = "Rodada %d" % round_shown if tab == "report" else "Batalhas travadas"
	return super()

func header_extra(row: HBoxContainer) -> void:
	if tab != "report":
		return
	if report.has("weather"):
		row.add_child(Kit.chip({"clear": "sun", "rain": "rain", "storm": "storm", "fog": "fog_weather", "snow": "snow_weather"}.get(report.weather, "sun"), Kit.name_of("weathers", report.weather)))
	var newest := int(Game.view.get("round", 1)) - 1
	var back: Button = UI.icon_button("arrow_left", "Rodada anterior", func() -> void: _open_round(round_shown - 1))
	back.disabled = round_shown <= 1
	var next: Button = UI.icon_button("arrow_right", "Rodada seguinte", func() -> void: _open_round(round_shown + 1))
	next.disabled = round_shown >= newest
	row.add_child(back)
	row.add_child(next)

func _open_round(n: int) -> void:
	var res: Dictionary = await screen.request("report.get", {"round": n})
	if not res.ok:
		UI.toast(res.message, "bad")
		return
	Sfx.play("page")
	report = res.data
	round_shown = n
	reset_scroll("main")
	refresh()

func _load_battles() -> void:
	var res: Dictionary = await screen.request("battle.list")
	if res.ok and is_inside_tree():
		_battles = res.data.get("battles", [])
		_loaded = true
		refresh()

func build() -> void:
	body.add_child(Kit.tabs([["report", "Relatório"], ["battles", "Todas as batalhas"]], tab, func(id: String) -> void:
		reset_scroll("main")
		tab = id
		if id == "battles" and not _loaded:
			_load_battles()
		refresh()))
	var box: VBoxContainer = UI.vbox(5)
	if tab == "battles":
		if _battles.is_empty():
			box.add_child(Kit.para("Nenhuma batalha registrada até aqui." if _loaded else "Consultando os cronistas...", UI.COLORS.text2))
		var sorted := _battles.duplicate()
		sorted.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.round) > int(b.round))
		for b in sorted:
			box.add_child(battle_row(b, true))
	else:
		_report(box)
	body.add_child(scroller("main", box))
	if tab == "report":
		var close_row: HBoxContainer = UI.hbox(6)
		close_row.alignment = BoxContainer.ALIGNMENT_CENTER
		var go: Button = Kit.button("Voltar ao mapa", close, "map", "primary")
		go.custom_minimum_size.x = 150
		close_row.add_child(go)
		body.add_child(close_row)

func _report(box: VBoxContainer) -> void:
	if report.is_empty():
		box.add_child(Kit.para("O primeiro relatório chega ao fim da rodada.", UI.COLORS.text2))
		return
	if not (report.get("battles", []) as Array).is_empty():
		box.add_child(Kit.section("Batalhas", "war"))
		for b in report.battles:
			box.add_child(battle_row(b, false))
	var made := Kit.card()
	made[1].add_child(Kit.section("Renda da rodada", "economy"))
	made[1].add_child(Kit.resources_flow(report.get("income", {}), true))
	box.add_child(made[0])
	for p in report.get("phases", []):
		if (p.items as Array).is_empty():
			continue
		var info: Array = PHASES.get(p.phase, [str(p.phase), "scroll"])
		var sheet := Kit.card("parchment")
		var h: HBoxContainer = UI.hbox(5)
		h.add_child(Kit.icon(info[1]))
		h.add_child(Kit.bold(info[0], UI.COLORS.ink_red))
		sheet[1].add_child(h)
		for it: Dictionary in p.items:
			var row: HBoxContainer = UI.hbox(5)
			var ic := Kit.icon(str(it.icon), 16, "", {"good": "check", "bad": "warning", "war": "war", "diplomacy": "treaty"}.get(it.tone, "info"))
			ic.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
			row.add_child(ic)
			row.add_child(UI.paragraph(str(it.text), "body", {"good": UI.COLORS.ink_green, "bad": UI.COLORS.ink_red, "war": UI.COLORS.ink_red}.get(it.tone, UI.COLORS.ink)))
			if it.get("territoryId") != null:
				var see: Button = UI.icon_button("eye", "Ver no mapa", func() -> void:
					screen.focus_territory(int(it.territoryId))
					close())
				row.add_child(see)
			sheet[1].add_child(row)
		box.add_child(sheet[0])

func battle_row(b: Dictionary, with_round: bool) -> Control:
	var made := Kit.card()
	var h: HBoxContainer = UI.hbox(6)
	made[1].add_child(h)
	h.add_child(Kit.icon("war"))
	var v: VBoxContainer = UI.vbox(1)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(v)
	v.add_child(Kit.clipped("%s em %s%s" % [Kit.BATTLE_KIND.get(b.kind, "Batalha"), b.territoryName, ", rodada %d" % int(b.round) if with_round else ""], UI.COLORS.title, true))
	var sides: HBoxContainer = UI.hbox(5)
	for s in [["a", b.attacker, b.attackerColor], ["d", b.defender, b.defenderColor]]:
		if s[0] == "d":
			sides.add_child(Kit.muted("contra"))
		var win: bool = b.winner == s[0]
		sides.add_child(Kit.text(str(s[1]), Game.color_of(s[2]).lightened(0.35)))
		sides.add_child(Kit.chip("skull", Kit.grouped(b.losses[s[0]]), "Baixas", UI.COLORS.text2))
		if win:
			sides.add_child(Kit.icon("crown", 16, "Vencedor"))
	v.add_child(sides)
	if b.captured:
		v.add_child(Kit.text("Território conquistado.", UI.COLORS.gold))
	var watch: Button = Kit.button("Assistir", func() -> void: screen.watch_battle(str(b.id)), "play", "primary" if b.involved else "normal")
	watch.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(watch)
	return made[0]
