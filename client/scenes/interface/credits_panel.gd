extends VBoxContainer
## Creditos dentro de um pergaminho.
const LINES := [
	["THRONE", "Estratégia medieval para até oito reinos."],
	["Arte e interface", "Pixel art original, desenhada por código para este jogo."],
	["Som e música", "Composições e efeitos sintetizados para este jogo."],
	["Tecnologia", "Godot Engine no cliente, Node.js e TypeScript no servidor."],
	["Agradecimento", "A quem senta à mesa para mais uma rodada."],
]

func _ready() -> void:
	custom_minimum_size.x = 380
	var sheet := UI.panel("parchment")
	add_child(sheet)
	var box := UI.vbox(9)
	sheet.add_child(UI.margin(box, 10, 6, 10, 8))
	for l in LINES:
		var item := UI.vbox(0)
		var t := UI.label(l[0], "title")
		t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		item.add_child(t)
		var p := UI.paragraph(l[1])
		p.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		item.add_child(p)
		box.add_child(item)
	var g := UI.button("Licenças da Godot", func() -> void:
		var text := UI.paragraph(Engine.get_license_text(), "small")
		text.custom_minimum_size.x = 460
		UI.modal("Licença da Godot Engine", text), "", "normal")
	g.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	add_child(g)
