extends Control
## Galeria de componentes: res://tests/shell_kit.tscn
func _ready() -> void:
	theme = UI.theme
	Game.set_catalog(JSON.parse_string(FileAccess.get_file_as_string("res://data/catalog.json")))
	var bg := ColorRect.new()
	bg.color = UI.COLORS.night
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var grid := GridContainer.new()
	grid.columns = 4
	grid.position = Vector2(12, 12)
	add_child(grid)
	for kind in ["stone", "wood", "parchment", "dark"]:
		var p := UI.panel(kind)
		p.custom_minimum_size = Vector2(225, 240)
		var v := UI.vbox(5)
		v.add_child(UI.label("Reino de Avalon", "title"))
		v.add_child(UI.label("Ação e coração, não é? 1234", "body"))
		v.add_child(UI.label("Texto pequeno: guarnição", "small"))
		v.add_child(UI.rich("[b]Negrito[/b] e normal: çãéíóúàêô"))
		for k in ["normal", "primary", "danger", "flat"]:
			var h := UI.hbox()
			var b := UI.button("Construir", Callable(), "gold" if k == "primary" else "", k)
			h.add_child(b)
			var d := UI.button("Inativo", Callable(), "", k)
			d.disabled = true
			h.add_child(d)
			v.add_child(h)
		v.add_child(UI.cost_row({"gold": 100, "wood": 50, "stone": 20}, {"gold": 500, "wood": 10, "stone": 40}))
		v.add_child(UI.bar(60, 100, UI.COLORS.gold, Vector2(120, 8)))
		p.add_child(v)
		grid.add_child(p)
	var v2 := UI.vbox()
	var le := LineEdit.new()
	le.placeholder_text = "Nome do reino"
	v2.add_child(le)
	var ob := OptionButton.new()
	for t in ["Pequeno", "Médio", "Grande"]:
		ob.add_item(t)
	v2.add_child(ob)
	var cb := CheckBox.new()
	cb.text = "Névoa de guerra"
	cb.button_pressed = true
	v2.add_child(cb)
	var cb2 := CheckBox.new()
	cb2.text = "Desmarcada"
	v2.add_child(cb2)
	var sl := HSlider.new()
	sl.value = 40
	v2.add_child(sl)
	var tabs := TabBar.new()
	for t in ["Mapa", "Economia", "Tempo"]:
		tabs.add_tab(t)
	v2.add_child(tabs)
	var ib := UI.hbox()
	for i in ["gold", "wood", "lion", "dragon"]:
		ib.add_child(UI.icon_button(i, "Dica"))
	v2.add_child(ib)
	grid.add_child(v2)
	var long := UI.vbox()
	for i in 20:
		long.add_child(UI.label("Linha %d" % i))
	var sc := UI.scroll(long)
	sc.custom_minimum_size = Vector2(180, 120)
	grid.add_child(sc)
	UI.toast("Ordem recebida pelo castelão.", "good")
	UI.toast("Recursos insuficientes para esta obra.", "bad")
	UI.toast("Um mensageiro chegou de Valdoria trazendo uma proposta de paz com termos longos.", "diplomacy")
	await _shot("shell_kit")
	UI.confirm("Declarar guerra?", "Valdoria tornar-se-á sua inimiga e seus aliados poderão reagir.", Callable(), true)
	await _shot("shell_kit_confirm")
	get_tree().quit()

func _shot(id: String) -> void:
	await get_tree().create_timer(0.6).timeout
	get_viewport().get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../.tools/preview/%s.png" % id))
