shader_type canvas_item;
// Chuva, neve e neblina em espaco de tela. kind: 0 nada, 1 chuva, 2 tempestade, 3 neblina, 4 neve
uniform int kind = 0;
uniform vec2 view_size = vec2(960.0, 540.0);
uniform vec2 camera = vec2(0.0);
uniform float flash = 0.0;
uniform sampler2D noise : repeat_enable, filter_linear;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rain(vec2 p, float speed, float cell, float len, float dens) {
	p.x += p.y * 0.22;
	float col = floor(p.x / cell);
	float off = h(vec2(col, 7.0)) * 400.0;
	float y = p.y - TIME * speed * (0.85 + 0.3 * h(vec2(col, 3.0))) + off;
	float row = floor(y / 90.0);
	float on = step(1.0 - dens, h(vec2(col, row)));
	float inx = step(mod(p.x, cell), 1.0);
	return on * inx * step(90.0 - len, mod(y, 90.0));
}
float snow(vec2 p, float speed, float cell, float dens) {
	p.y -= TIME * speed;
	p.x -= TIME * speed * 0.35 + sin(TIME * 0.7 + floor(p.y / cell)) * 3.0;
	vec2 c = floor(p / cell);
	vec2 o = vec2(h(c), h(c + 9.0)) * (cell - 3.0);
	vec2 q = floor(p - c * cell - o);
	float s = h(c + 4.0) > 0.6 ? 2.0 : 1.0;
	return step(1.0 - dens, h(c + 2.0)) * step(0.0, q.x) * step(q.x, s - 0.5) * step(0.0, q.y) * step(q.y, s - 0.5);
}
void fragment() {
	vec2 p = floor(UV * view_size);
	vec2 w = p + camera;
	vec4 c = vec4(0.0);
	if (kind == 1 || kind == 2) {
		float r = rain(w * vec2(1.0), 620.0, 9.0, 16.0, 0.42) * 0.45 + rain(w * 1.0 + 31.0, 460.0, 7.0, 9.0, 0.35) * 0.25;
		if (kind == 2) r += rain(w + 77.0, 760.0, 6.0, 22.0, 0.5) * 0.4;
		vec4 tint = vec4(0.10, 0.15, 0.27, kind == 2 ? 0.30 : 0.17);
		c = mix(tint, vec4(0.72, 0.82, 0.92, 0.75), min(r, 1.0));
	} else if (kind == 3) {
		float n = texture(noise, w / 700.0 + vec2(TIME * 0.012, 0.0)).r * 0.6 + texture(noise, w / 300.0 - vec2(TIME * 0.008, TIME * 0.004)).r * 0.4;
		float a = smoothstep(0.3, 0.75, n);
		c = vec4(0.78, 0.82, 0.86, 0.14 + 0.42 * floor(a * 6.0) / 6.0);
	} else if (kind == 4) {
		float s = snow(w, 46.0, 24.0, 0.7) + snow(w + 200.0, 30.0, 16.0, 0.5) * 0.7 + snow(w + 90.0, 70.0, 36.0, 0.8);
		c = mix(vec4(0.62, 0.72, 0.88, 0.13), vec4(1.0, 1.0, 1.0, 0.92), min(s, 1.0));
	}
	c = mix(c, vec4(0.92, 0.95, 1.0, 0.75), flash);
	COLOR = c;
}
