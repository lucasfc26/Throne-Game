shader_type canvas_item;
// Fundo da masmorra: rocha ou alvenaria com pilares, nichos e estalactites, iluminado por tochas periodicas.
uniform vec2 size = vec2(2200.0, 476.0);
uniform vec2 origin = vec2(-300.0, -210.0);
uniform float t = 0.0;
uniform bool built = true;
uniform float torch_gap = 210.0;
uniform vec2 torch_at = vec2(60.0, 206.0);
uniform vec3 stone : source_color = vec3(0.29, 0.29, 0.38);
uniform vec3 fire : source_color = vec3(1.0, 0.62, 0.28);
varying vec4 tint;
void vertex() { tint = COLOR; }
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void fragment() {
	vec2 p = floor(UV * size) + origin;
	float d = mod(p.x + p.y * 2.0, 4.0) / 4.0;
	float n = vn(p / vec2(34.0, 22.0)) * 0.6 + vn(p / vec2(11.0, 8.0) + 9.0) * 0.4;
	float shade = 0.5 + 0.5 * n;
	float px = mod(p.x - torch_at.x + torch_gap * 0.5, torch_gap) - torch_gap * 0.5;
	float pil = abs(abs(px) - torch_gap * 0.5);
	if (built) {
		float row = floor(p.y / 13.0);
		float cx = p.x + mod(row, 2.0) * 13.0;
		vec2 f = vec2(mod(cx, 26.0), mod(p.y, 13.0));
		shade = 0.62 + 0.26 * h21(vec2(floor(cx / 26.0), row)) + (n - 0.5) * 0.3;
		if (f.x < 1.0 || f.y < 1.0) shade *= 0.6;
		else if (f.y < 2.0) shade *= 1.18;
		// arcos cegos entre os pilares
		float ay = 214.0 - sqrt(max(0.0, 1.0 - pow(px / 52.0, 2.0))) * 44.0;
		if (abs(px) < 52.0 && p.y > ay && abs(px) > 22.0) shade *= 0.72;
		if (pil < 17.0) {
			shade = 0.86 - pil * 0.022 + (n - 0.5) * 0.2;
			if (mod(p.y, 21.0) < 1.0) shade *= 0.65;
			if (p.y > 248.0 || abs(p.y - 120.0) < 4.0) shade *= 1.12;
			if (pil > 16.0) shade = 0.25;
		}
	} else {
		float ridge = vn(vec2(p.x / 26.0, p.y / 60.0));
		shade = 0.45 + floor((ridge * 0.6 + n * 0.5) * 6.0 + d) / 10.0;
		if (vn(p / vec2(13.0, 40.0) + 4.0) > 0.72) shade *= 0.66;
	}
	// teto irregular e estalactites
	float tip = 64.0 + 46.0 * vn(vec2(p.x / 46.0, 2.0)) + 54.0 * pow(vn(vec2(p.x / 9.0, 5.0)), 4.0);
	float up = 1.0 - smoothstep(tip - 40.0, tip + 60.0, p.y);
	vec3 c = stone * shade * mix(1.0, 0.16, up);
	if (p.y < tip) c = vec3(0.035, 0.035, 0.06) + stone * 0.06 * n;
	float flick = 0.94 + 0.06 * sin(t * 9.0 + floor((p.x - torch_at.x) / torch_gap) * 4.0) + 0.03 * sin(t * 23.0);
	float l = clamp(1.0 - length(vec2(px, (p.y - torch_at.y) * 1.1)) / (125.0 * flick), 0.0, 1.0);
	l = floor(l * 7.0 + d) / 7.0;
	c = c * (0.62 + l * 1.5) + fire * l * l * 0.24 * (0.5 + shade);
	COLOR = vec4(c, 1.0) * tint;
}
