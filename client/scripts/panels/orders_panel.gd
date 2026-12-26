extends "res://scripts/panels/base.gd"
## Ordens da rodada, com custo e cancelamento individual.
const ICONS := {"build": "hammer", "repair": "hammer", "recruit": "army", "hire_general": "general", "march": "army", "halt": "pause", "defense": "shield", "tax": "tax", "research": "book", "explore": "exploration", "spy": "espionage", "exchange": "trade"}

func _init() -> void:
	super()
	title = "Ordens da rodada"
	icon_id = "scroll"
	wanted_width = 330

func build() -> void:
	var box: VBoxContainer = UI.vbox(4)
	var orders: Array = Game.view.get("orders", [])
	if orders.is_empty():
		box.add_child(Kit.para("Nenhuma ordem emitida. Construa, recrute ou marche: tudo acontece ao fim da rodada.", UI.COLORS.text2))
	for o: Dictionary in orders:
		var made := Kit.card()
		var h: HBoxContainer = UI.hbox(5)
		h.add_child(Kit.icon(ICONS.get(o.order.type, "scroll")))
		var v: VBoxContainer = UI.vbox(1)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.add_child(Kit.para(str(o.summary)))
		if not (o.cost as Dictionary).is_empty():
			v.add_child(UI.cost_row(o.cost))
		h.add_child(v)
		h.add_child(UI.icon_button("cross", "Cancelar ordem", func() -> void: screen.cancel(str(o.id))))
		made[1].add_child(h)
		box.add_child(made[0])
	body.add_child(scroller("main", box))
