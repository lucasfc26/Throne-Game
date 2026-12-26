extends RefCounted
## Gera BattleRecords falsos apenas para desenvolver e testar o visualizador (nao e regra de jogo).

static func make(kind: String, seed_value: int, opts := {}) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value
	var siege := kind == "siege"
	var dungeon := kind == "dungeon"
	var a_wins: bool = opts.get("a_wins", true)
	var wl: int = opts.get("wall_level", 2)
	var groups := []
	var add := func(side: String, unit: String, count: int, post := "field", color: Variant = null) -> void:
		var i := groups.filter(func(g: Dictionary) -> bool: return g.side == side).size()
		groups.append({"id": side + str(i), "side": side, "kingdomId": side, "color": color, "unit": unit, "post": post, "count": count})
	if dungeon:
		add.call("a", "infantry", 24, "field", "blue"); add.call("a", "archer", 14, "field", "blue"); add.call("a", "adventurer", 8, "field", "blue"); add.call("a", "knight", 6, "field", "blue")
		add.call("d", "skeleton", 30); add.call("d", "goblin", 22); add.call("d", "orc", 8); add.call("d", "troll", 2); add.call("d", "dragon", 1)
	else:
		add.call("a", "infantry", 220, "field", "blue"); add.call("a", "spearman", 120, "field", "blue"); add.call("a", "archer", 140, "field", "blue")
		add.call("a", "heavy_cavalry", 70, "field", "blue"); add.call("a", "light_cavalry", 40, "field", "emerald"); add.call("a", "militia", 90, "field", "emerald")
		if siege:
			add.call("a", "ram", 2, "field", "blue"); add.call("a", "catapult", 4, "field", "blue"); add.call("a", "trebuchet", 2, "field", "blue"); add.call("a", "siege_tower", 2, "field", "blue")
			add.call("d", "archer", 120, "walls", "crimson"); add.call("d", "crossbowman", 50, "walls", "crimson"); add.call("d", "infantry", 80, "walls", "crimson")
			add.call("d", "spearman", 90, "field", "crimson"); add.call("d", "militia", 80, "reserve", "crimson"); add.call("d", "knight", 20, "keep", "crimson")
		else:
			add.call("d", "infantry", 180, "field", "crimson"); add.call("d", "spearman", 140, "field", "crimson"); add.call("d", "crossbowman", 80, "field", "crimson")
			add.call("d", "heavy_cavalry", 60, "field", "crimson"); add.call("d", "mercenary", 60, "field", "gold")
	var plan: Array = [["march", 3], ["recon", 2], ["clash", 5], ["siege", 9], ["invasion", 5], ["inner", 5], ["keep", 5], ["result", 1]] if siege else [["march", 3], ["recon", 2], ["clash", 14], ["result", 1]]
	var counts := {}
	for g in groups:
		counts[g.id] = g.count
	var wall_max := 400.0 * wl
	var gate_max := 250.0 * wl
	var castle_max := 900.0
	var wall := wall_max if siege else 0.0
	var gate := gate_max if siege else 0.0
	var castle := castle_max if siege else 0.0
	var frames := []
	var timeline := []
	var morale := {"a": 90.0, "d": 88.0}
	var t := 0
	var by := func(side: String, units: Array) -> Array: return groups.filter(func(g: Dictionary) -> bool: return g.side == side and g.unit in units and counts[g.id] > 0)
	var hurt := func(id: String, f: float) -> int:
		var loss := mini(counts[id], maxi(1, int(counts[id] * f * rng.randf_range(0.6, 1.4))))
		counts[id] -= loss
		return loss
	for step in plan:
		for i in int(step[1]):
			var acts := []
			var st: String = step[0]
			if i == 0:
				timeline.append({"t": t, "stage": st, "text": {"march": "O exército azul avança ao som dos tambores.", "recon": "Batedores observam as linhas inimigas.", "clash": "As linhas se chocam!", "siege": "Pedras caem sobre as muralhas.", "invasion": "A muralha cede. Os atacantes invadem a cidade!", "inner": "Luta casa a casa pelas ruas.", "keep": "O castelo está cercado.", "result": "A batalha chegou ao fim."}[st]})
			var ea := 0.05 if a_wins else 0.13
			var ed := 0.13 if a_wins else 0.05
			if st in ["clash", "siege", "invasion", "inner", "keep"]:
				var foes: Array = groups.filter(func(g: Dictionary) -> bool: return g.side == "d" and counts[g.id] > 0)
				var mine: Array = groups.filter(func(g: Dictionary) -> bool: return g.side == "a" and counts[g.id] > 0)
				if siege and st == "clash":
					foes = foes.filter(func(g: Dictionary) -> bool: return g.post == "field")
				if siege and st == "siege":
					foes = foes.filter(func(g: Dictionary) -> bool: return g.post == "walls")
				for g in by.call("a", ["archer", "crossbowman"]):
					if foes.size():
						var h: Dictionary = foes[rng.randi() % foes.size()]
						acts.append({"k": "shoot", "from": g.id, "to": h.id, "n": hurt.call(h.id, ed * 0.6)})
				for g in by.call("d", ["archer", "crossbowman"]):
					if mine.size():
						var h: Dictionary = mine[rng.randi() % mine.size()]
						acts.append({"k": "shoot", "from": g.id, "to": h.id, "n": hurt.call(h.id, ea * 0.7)})
				if siege and st == "siege":
					for g in by.call("a", ["catapult", "trebuchet"]):
						var dmg := wall_max / 14.0
						wall = maxf(0.0, wall - dmg)
						acts.append({"k": "bombard", "from": g.id, "to": "wall", "n": int(dmg)})
					for g in by.call("a", ["ram"]):
						if gate > 0:
							gate = maxf(0.0, gate - gate_max / 6.0)
							acts.append({"k": "ram", "from": g.id, "to": "gate", "n": int(gate_max / 6.0)})
							if gate <= 0: acts.append({"k": "gate_broken", "to": "gate"})
					if wall <= 0 and frames[-1].wall > 0: acts.append({"k": "wall_broken", "to": "wall"})
					acts.append({"k": "tower_shot", "from": "tower", "to": mine[rng.randi() % mine.size()].id, "n": 1})
					if i > 3:
						for g in by.call("a", ["infantry"]):
							acts.append({"k": "climb", "from": g.id, "to": "wall", "n": 2})
							if foes.size(): acts.append({"k": "melee", "from": g.id, "to": foes[0].id, "n": hurt.call(foes[0].id, ed)})
				else:
					for g in by.call("a", ["infantry", "spearman", "heavy_cavalry", "light_cavalry", "militia", "adventurer", "knight"]):
						if siege and st == "invasion" and i == 0: acts.append({"k": "enter", "from": g.id})
						if foes.size():
							var h: Dictionary = foes[rng.randi() % foes.size()]
							var cav: bool = g.unit in ["heavy_cavalry", "light_cavalry", "knight"]
							acts.append({"k": "charge" if cav and i < 2 else "melee", "from": g.id, "to": h.id, "n": hurt.call(h.id, ed)})
							acts.append({"k": "melee", "from": h.id, "to": g.id, "n": hurt.call(g.id, ea)})
				if siege and st == "keep":
					castle = maxf(0.0, castle - castle_max / 5.0)
					acts.append({"k": "castle_hit", "to": "castle", "n": int(castle_max / 5.0)})
					if castle <= 0: acts.append({"k": "castle_falls", "to": "castle"})
				if st == "inner" and i == 0:
					for g in by.call("d", ["militia"]): acts.append({"k": "reserve_joins", "from": g.id})
				if i == 3 and st == "clash" and not dungeon:
					acts.append({"k": "general_wounded", "to": "d" if a_wins else "a"})
					timeline.append({"t": t, "stage": st, "text": "O general inimigo foi ferido no combate!"})
			var loser := "d" if a_wins else "a"
			morale[loser] = maxf(5.0, morale[loser] - (4.0 if st != "march" else 0.0))
			var last_fight: bool = st == ("keep" if siege else "clash") and i == int(step[1]) - 1
			if last_fight:
				for g in groups:
					if g.side == loser and counts[g.id] > 0:
						acts.append({"k": "rout", "from": g.id})
				acts.append({"k": "morale_break", "from": loser})
			frames.append({"t": t, "stage": st, "counts": counts.duplicate(), "morale": morale.duplicate(), "wall": wall, "gate": gate, "castle": castle, "actions": acts})
			t += 1
	var res_groups := {}
	for g in groups:
		var lost: int = g.count - counts[g.id]
		res_groups[g.id] = {"start": g.count, "dead": lost - lost / 3, "wounded": lost / 3, "survived": counts[g.id]}
	var bl := []
	for b in ["town_hall", "market", "barracks", "church", "tavern", "smithy", "housing", "farm", "arcane_tower", "library"]:
		bl.append({"type": b, "level": 1 + rng.randi() % 3})
	return {
		"id": "fake", "round": 7, "seed": seed_value, "kind": kind, "territoryId": 3, "territoryName": opts.get("name", "Vale do Corvo"),
		"biome": opts.get("biome", "plains"), "weather": opts.get("weather", "clear"),
		"sides": {
			"a": {"kingdoms": [{"id": "a", "name": "Reino de Valdoria", "color": "blue"}, {"id": "b", "name": "Marca de Esmeril", "color": "emerald"}], "general": {"id": "g1", "name": "Aldric, o Severo", "trait": "aggressive", "level": 4, "portrait": 2}, "strategy": "assault", "power": 5200},
			"d": {"kingdoms": [{"id": null if dungeon else "d", "name": "Guardiões da Cripta" if dungeon else "Coroa de Rubralto", "color": null if dungeon else "crimson"}], "general": null if dungeon else {"id": "g2", "name": "Isolda de Pedraviva", "trait": "defensive", "level": 5, "portrait": 9}, "strategy": "hold", "power": 4300},
		},
		"fort": {"wallLevel": wl, "wallMax": wall_max, "gateMax": gate_max, "towers": 2 + wl, "moat": 1 if wl > 1 else 0, "traps": 1, "castleLevel": 1 + wl, "castleMax": castle_max, "buildings": bl} if siege else null,
		"groups": groups, "frames": frames, "timeline": timeline,
		"result": {"winner": "a" if a_wins else "d", "reason": "O exército defensor foi destroçado." if a_wins else "Os atacantes perderam a coragem e fugiram.", "castleDamage": castle_max - castle if siege else 0, "territoryCaptured": a_wins, "kingdomFallen": null,
			"loot": {"gold": 320, "wood": 140, "stone": 60, "iron": 25, "food": 210, "arcane": 0, "influence": 5} if a_wins else {}, "destroyed": ["barracks", "market"] if siege and a_wins else [], "groups": res_groups,
			"generals": [{"side": "a", "id": "g1", "name": "Aldric, o Severo", "xpGained": 120, "level": 5, "fate": "ok"}] + ([] if dungeon else [{"side": "d", "id": "g2", "name": "Isolda de Pedraviva", "xpGained": 40, "level": 5, "fate": "wounded"}])},
	}
