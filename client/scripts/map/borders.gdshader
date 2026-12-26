shader_type canvas_item;
// Fronteiras: brilho interno na cor do dono, linhas finas entre territorios, destaque de selecao e foco.
uniform sampler2D owner_tex : filter_nearest;     // rgb = cor do dono, a = indice/255
uniform sampler2D terr_tex : filter_nearest;      // r,g = id+1 (baixo, alto), b = 1 se conhecido
uniform vec2 map_size = vec2(1.0);
uniform float hover_id = -1.0;
uniform float selected_id = -1.0;
uniform float strength = 1.0;

int terr(vec2 c) {
	if (c.x < 0.0 || c.y < 0.0 || c.x >= map_size.x || c.y >= map_size.y) return 0;
	vec4 t = texture(terr_tex, (c + 0.5) / map_size);
	return int(t.r * 255.0 + 0.5) + int(t.g * 255.0 + 0.5) * 256;
}
int own(vec2 c) {
	if (c.x < 0.0 || c.y < 0.0 || c.x >= map_size.x || c.y >= map_size.y) return 0;
	return int(texture(owner_tex, (c + 0.5) / map_size).a * 255.0 + 0.5);
}
void fragment() {
	vec2 p = UV * map_size;
	vec2 cell = floor(p);
	vec2 px = floor(fract(p) * 16.0);
	int t = terr(cell);
	vec4 here = texture(owner_tex, (cell + 0.5) / map_size);
	int o = int(here.a * 255.0 + 0.5);
	vec4 col = vec4(0.0);
	if (t > 0) {
		float d_own = 99.0;
		float d_ter = 99.0;
		for (int y = -1; y <= 1; y++) {
			for (int x = -1; x <= 1; x++) {
				if (x == 0 && y == 0) continue;
				vec2 off = vec2(float(x), float(y));
				float dx = x == 0 ? 0.0 : (x < 0 ? px.x : 15.0 - px.x);
				float dy = y == 0 ? 0.0 : (y < 0 ? px.y : 15.0 - px.y);
				float d = max(dx, dy);
				if (x != 0 && y != 0) d = length(vec2(dx, dy));
				if (terr(cell + off) != t) {
					d_ter = min(d_ter, d);
					if (own(cell + off) != o || own(cell + off) == 0) d_own = min(d_own, d);
				}
			}
		}
		float checker = mod(px.x + px.y, 2.0);
		if (o > 1) {
			if (d_own < 1.0) col = vec4(here.rgb * 0.35, 0.9);
			else if (d_own < 2.5) col = vec4(mix(here.rgb, vec3(1.0), 0.25), 0.95);
			else if (d_own < 9.0) col = vec4(here.rgb, (0.42 - 0.045 * d_own) * (0.8 + 0.4 * checker));
			else col = vec4(here.rgb, 0.05);
			if (d_own > 2.0 && d_ter < 1.0 && mod(px.x + px.y, 4.0) < 2.0) col = vec4(here.rgb * 0.55, 0.65);
		} else if (d_ter < 1.0 && mod(px.x + px.y, 6.0) < 3.0) {
			col = o == 1 ? vec4(0.93, 0.88, 0.76, 0.55) : vec4(0.42, 0.30, 0.20, 0.55);
		}
		col.a *= strength;
		if (abs(float(t) - 1.0 - hover_id) < 0.5) {
			col = mix(col, vec4(1.0, 0.96, 0.82, max(col.a, 0.16)), d_ter < 1.0 ? 0.85 : 0.35);
			if (d_ter < 1.0) col.a = 0.85;
		}
		if (abs(float(t) - 1.0 - selected_id) < 0.5) {
			float pulse = 0.65 + 0.35 * sin(TIME * 4.0);
			float march = step(0.5, fract((px.x + px.y + cell.x * 16.0 + cell.y * 16.0) / 8.0 - TIME * 0.8));
			if (d_ter < 1.5) col = vec4(mix(vec3(0.85, 0.64, 0.25), vec3(1.0, 0.93, 0.62), march), 1.0);
			else if (d_ter < 6.0) col = vec4(1.0, 0.82, 0.4, 0.32 * pulse * (1.0 - d_ter / 6.0) + col.a * 0.5);
		}
	}
	COLOR = col;
}
