shader_type canvas_item;
// Ceu em faixas com dithering, nuvens e serras; usado quando nao ha camadas de fundo proprias.
uniform vec3 top : source_color;
uniform vec3 low : source_color;
uniform vec3 ridge : source_color;
uniform vec3 cloud : source_color;
uniform vec2 size = vec2(2400.0, 460.0);
uniform float t = 0.0;
uniform float cover = 0.4;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
varying vec4 tint;

void vertex() {
	tint = COLOR;
}

void fragment() {
	vec2 p = floor(UV * size);
	float d = mod(p.x + p.y * 2.0, 4.0) / 4.0;
	float v = clamp(p.y / size.y, 0.0, 1.0);
	vec3 c = mix(top, low, floor(v * 12.0 + d) / 12.0);
	float cl = vn(vec2(p.x / 120.0 + t * 0.02, p.y / 26.0)) * 0.65 + vn(vec2(p.x / 38.0 + t * 0.03, p.y / 11.0)) * 0.35;
	if (cl > 1.0 - cover * (1.0 - v * 0.5) + d * 0.04) c = mix(c, cloud, 0.65);
	for (int i = 0; i < 3; i++) {
		float k = float(i);
		float y = size.y - 74.0 + k * 24.0 - 58.0 * n1(p.x / (150.0 - k * 30.0) + k * 9.0) * (1.0 - k * 0.22) - 14.0 * n1(p.x / 21.0 + k * 5.0);
		if (p.y > y) c = mix(ridge, low, 0.62 - k * 0.26) * (p.y < y + 2.0 ? 1.1 : 1.0);
	}
	COLOR = vec4(c, 1.0) * tint;
}
