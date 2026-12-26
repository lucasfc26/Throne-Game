extends "res://scripts/panels/base.gd"
## Acontecimentos em curso e noticias recentes.
func _init() -> void:
	super()
	title = "Acontecimentos"
	icon_id = "bell"
	wanted_width = 340

func build() -> void:
	var box: VBoxContainer = UI.vbox(4)
	for e: Dictionary in Game.view.get("events", []):
		var made := Kit.card()
		var h: HBoxContainer = UI.hbox(5)
		h.add_child(Kit.icon("event_" + str(e.type), 16, "", "bell"))
		h.add_child(Kit.clipped(str(e.name), UI.COLORS.title, true))
		h.add_child(Kit.muted(Kit.rounds(e.roundsLeft)))
		if e.territoryId != null:
			h.add_child(UI.icon_button("eye", "Ver no mapa", func() -> void: screen.focus_territory(int(e.territoryId))))
		made[1].add_child(h)
		made[1].add_child(Kit.para(str(e.text)))
		box.add_child(made[0])
	if (Game.view.get("events", []) as Array).is_empty():
		box.add_child(Kit.para("Dias tranquilos: nenhum acontecimento em curso.", UI.COLORS.text2))
	box.add_child(Kit.section("Notícias", "scroll"))
	for n in screen.news:
		var h: HBoxContainer = UI.hbox(5)
		h.add_child(Kit.icon(str(n.icon), 16, "", "info"))
		h.add_child(Kit.para(str(n.text), {"good": UI.COLORS.good_text, "bad": UI.COLORS.bad_text, "war": UI.COLORS.bad_text, "diplomacy": UI.COLORS.gold}.get(n.tone, UI.COLORS.ivory)))
		box.add_child(h)
	if (screen.news as Array).is_empty():
		box.add_child(Kit.muted("Sem notícias ainda."))
	body.add_child(scroller("main", box))
