shader_type canvas_item;
// Clima em espaco de tela: 1 chuva, 2 tempestade, 3 neblina, 4 neve. Vinheta e sombras para a masmorra.
uniform int kind = 0;
uniform float t = 0.0;
uniform vec2 view = vec2(960.0, 540.0);
uniform vec2 cam = vec2(0.0);
uniform float vignette = 0.25;
uniform vec3 fog_color : source_color = vec3(0.75, 0.79, 0.84);
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void fragment() {
	vec2 p = floor(UV * view);
	vec4 c = vec4(0.0);
	if (kind == 1 || kind == 2) {
		for (int i = 0; i < 3; i++) {
			float k = float(i);
			float sp = 560.0 + k * 150.0;
			float slant = kind == 2 ? 0.42 : 0.18;
			vec2 q = vec2(p.x + cam.x * (0.6 + k * 0.2) + p.y * slant, p.y - t * sp);
			vec2 g = vec2(23.0 - k * 4.0, 74.0 + k * 22.0);
			vec2 cell = floor(q / g);
			q.y += h21(vec2(cell.x, k)) * g.y;
			cell = floor(q / g);
			vec2 f = q - cell * g;
			float r = h21(cell + k * 17.0);
			if (r > (kind == 2 ? 0.35 : 0.55) && abs(f.x - floor(r * g.x)) < 0.8 && f.y < 11.0 + k * 5.0) c = vec4(0.72, 0.82, 0.93, 0.20 + k * 0.10);
		}
	} else if (kind == 4) {
		for (int i = 0; i < 4; i++) {
			float k = float(i);
			vec2 q = vec2(p.x + cam.x * (0.5 + k * 0.2) + sin(t * 0.9 + p.y * 0.02 + k * 2.0) * 9.0 + t * (14.0 + k * 9.0), p.y - t * (38.0 + k * 22.0));
			float g = 40.0 - k * 5.0;
			vec2 cell = floor(q / g);
			vec2 f = q - cell * g;
			vec2 o = floor(vec2(h21(cell + k), h21(cell + k + 9.0)) * (g - 4.0));
			float s = k < 2.0 ? 1.0 : 2.0;
			if (f.x >= o.x && f.x < o.x + s && f.y >= o.y && f.y < o.y + s) c = vec4(0.95, 0.97, 1.0, 0.55 + k * 0.1);
		}
	} else if (kind == 3) {
		vec2 q = floor(p / 2.0) * 2.0;
		float n = vn(vec2(q.x + cam.x * 0.8 + t * 12.0, q.y * 2.4) / 150.0) * 0.6 + vn(vec2(q.x + cam.x - t * 9.0, q.y * 2.2) / 52.0) * 0.4;
		float band = smoothstep(0.12, 0.45, UV.y) * (1.0 - smoothstep(0.72, 1.0, UV.y) * 0.5);
		c = vec4(fog_color, floor(clamp(n * 1.25 - 0.22, 0.0, 0.72) * band * 9.0 + mod(p.x + p.y, 2.0) * 0.5) / 9.0);
	}
	vec2 v = (UV - 0.5) * vec2(1.0, 0.92);
	float dark = smoothstep(0.32, 0.78, length(v)) * vignette;
	c = vec4(mix(c.rgb, vec3(0.03, 0.03, 0.07), dark), max(c.a, dark) );
	COLOR = c;
}
