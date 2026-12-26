shader_type canvas_item;
// Chao do campo de batalha em pixel art procedural: bioma, estrada, fosso, ruas, lama e marcas da luta.
uniform vec3 pal[5] : source_color;
uniform vec3 dirt[3] : source_color;
uniform vec2 size = vec2(2400.0, 560.0);
uniform vec2 origin = vec2(-200.0, 262.0);
uniform bool dungeon = false;
uniform bool natural = false;
uniform bool walls = false;
uniform bool city = false;
uniform float wall_mid = 1130.0;
uniform float gate_y = 412.0;
uniform float corner_y = 484.0;
uniform float moat = 0.0;
uniform float t = 0.0;
uniform float mud = 0.0;
uniform float mud_x = 780.0;
uniform float wet = 0.0;
uniform float cover = 0.0;
uniform float clouds = 0.0;
uniform float tufts = 0.6;
// altura da borda irregular e pontilhada em que o chao se mistura ao cenario do fundo (0 = corte reto)
uniform float feather = 0.0;

float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float bayer(vec2 p) {
	ivec2 q = ivec2(mod(p, 4.0));
	int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
	return (float(m[q.y * 4 + q.x]) + 0.5) / 16.0;
}
vec3 tone(float v, float d) {
	int i = int(clamp(floor(v * 5.0 + (d - 0.5) * 0.9), 0.0, 4.0));
	return pal[i];
}

varying vec4 tint;

void vertex() {
	tint = COLOR;
}

void fragment() {
	vec2 p = floor(UV * size) + origin;
	float d = bayer(p);
	float depth = clamp((p.y - origin.y) / 240.0, 0.0, 1.0);
	float yy = p.y - origin.y;
	vec2 q = vec2(p.x, yy < 240.0 ? 3.0 * yy - 0.0025 * yy * yy : 576.0 + (yy - 240.0) * 1.8);
	float n = vn(q / 96.0) * 0.55 + vn(q / 31.0 + 7.0) * 0.3 + vn(q / 9.0 + 3.0) * 0.15;
	vec3 c;
	float wx = wall_mid + (p.y - 386.0) * 2.0;
	bool in_city = city && (walls ? (p.x > wx && p.y < corner_y) : p.x > wall_mid + 330.0 + (p.y - 386.0) * 0.6 + vn(q / 22.0) * 40.0);
	if (dungeon) {
		// lajes gastas em perspectiva: mais baixas ao fundo, largas perto da camera
		float v = sqrt(max(0.0, yy)) * 1.35;
		float row = floor(v);
		float w = 26.0 + row * 1.5;
		float cx = p.x - 780.0 + (p.x - 780.0) * 0.0 + h21(vec2(row, 7.0)) * w;
		vec2 cell = vec2(floor(cx / w), row);
		vec2 f = vec2(mod(cx, w), fract(v) * 14.0);
		float b = 0.30 + 0.22 * h21(cell) + (n - 0.5) * 0.7;
		c = tone(b, d);
		if (f.x < 1.0 || f.y < 1.0) c = mix(c, pal[0] * 0.7, 0.75);
		else if (f.y < 2.4 && h21(cell + 1.0) > 0.4) c = mix(c, pal[4], 0.12);
		if (h21(cell + 4.0) > 0.9) c *= 0.82;
		if (natural) {
			// rocha viva: camadas irregulares, fendas e cascalho
			float r = vn(q / vec2(58.0, 44.0) + 3.0) * 0.55 + vn(q / vec2(17.0, 15.0)) * 0.3 + vn(q / 6.0) * 0.15;
			float step1 = floor(r * 6.0 + (d - 0.5) * 0.5) / 6.0;
			c = mix(tone(step1 * 1.05 - 0.02, 0.5), dirt[1], 0.34);
			float edge = fract(r * 6.0);
			if (edge < 0.07) c *= 0.62;
			else if (edge < 0.15) c *= 1.14;
			vec2 gc = floor(p / vec2(13.0, 8.0));
			vec2 gf = p - gc * vec2(13.0, 8.0) - vec2(3.0 + 7.0 * h21(gc), 4.0);
			if (h21(gc + 8.0) > 0.8 && length(gf * vec2(1.0, 1.6)) < 2.2) c = gf.y < 0.0 ? pal[4] : pal[1];
		}
		float crack = abs(vn(q / 14.0 + cell) - 0.5);
		if (h21(cell + 9.0) > 0.72 && crack < 0.018) c = pal[0] * 0.8;
		if (n > 0.66 && h21(floor(p / 2.0)) > 0.5) c = mix(c, vec3(0.20, 0.30, 0.20), 0.45);
		// luz das tochas da parede e das piras da frente
		float px = mod(p.x - 60.0 + 105.0, 210.0) - 105.0;
		float flick = 0.95 + 0.05 * sin(t * 9.0 + floor((p.x - 60.0) / 210.0) * 4.0);
		float l = clamp(1.0 - length(vec2(px, yy * 1.5)) / (135.0 * flick), 0.0, 1.0);
		float mx = mod(p.x + 45.0 + 210.0, 420.0) - 210.0;
		l = max(l, clamp(1.0 - length(vec2(mx, (yy - 236.0) * 1.7)) / (170.0 * flick), 0.0, 1.0));
		l = floor(l * 7.0 + d) / 7.0;
		c = c * (0.74 + l * 1.15) + vec3(1.0, 0.55, 0.22) * l * l * 0.17;
	} else {
		c = tone(0.16 + n * 0.74 + depth * 0.05, d);
		// tufos, pedrinhas e flores
		vec2 g = vec2(9.0, 6.0);
		vec2 cell = floor(p / g);
		vec2 f = p - cell * g;
		float r = h21(cell);
		if (r > 1.0 - tufts * 0.34) {
			float ox = floor(r * 977.0 - floor(r * 977.0 / 5.0) * 5.0) + 1.0;
			if (f.x == ox && f.y > 1.0 && f.y < 5.0) c = pal[4];
			if (f.x == ox + 1.0 && f.y > 2.0 && f.y < 5.0) c = pal[3];
			if (f.x == ox - 1.0 && f.y == 3.0) c = pal[3];
			if (f.y == 5.0 && abs(f.x - ox) < 2.0) c = pal[0];
		}
		vec2 g2 = vec2(37.0, 19.0);
		vec2 c2 = floor(p / g2);
		vec2 f2 = p - c2 * g2 - vec2(8.0 + 20.0 * h21(c2 + 5.0), 9.0);
		if (h21(c2 + 2.0) > 0.86) {
			float e = length(f2 * vec2(1.0, 1.7));
			if (e < 4.0) c = f2.y < 0.0 && f2.x < 1.0 ? dirt[2] * 1.12 : dirt[1];
			else if (e < 5.0) c = pal[0] * 0.9;
		}
		// estrada
		float ry = gate_y + sin(p.x * 0.011) * 7.0 * (walls ? smoothstep(0.0, 260.0, wx - p.x) : 1.0) + (vn(vec2(p.x / 24.0, 1.0)) - 0.5) * 6.0;
		float rd = abs(p.y - ry) + (vn(q / 7.0) - 0.5) * 7.0;
		if (rd < 13.0 && !in_city) {
			c = dirt[int(clamp(floor((0.2 + n * 0.9) * 3.0 + (d - 0.5)), 0.0, 2.0))];
			if (abs(abs(p.y - ry) - 6.0) < 1.2 && vn(vec2(p.x / 13.0, 4.0)) > 0.35) c = dirt[0];
		} else if (rd < 15.0 && !in_city) c = mix(c, pal[0], 0.6);
		// lama pisoteada pela batalha
		float md = 1.0 - smoothstep(60.0, 330.0, abs(p.x - mud_x - (walls ? (p.y - 386.0) * 1.5 : 0.0)));
		float mv = md * mud * (0.35 + n) * smoothstep(0.05, 0.25, depth);
		if (mv > 0.36 + d * 0.3 && !in_city) c = dirt[n > 0.5 ? 1 : 0];
		// neve ou poeira acumulada
		if (cover > 0.0 && n * 0.8 + d * 0.25 < cover) c = mix(c, vec3(0.86, 0.91, 0.97), 0.8);
	}
	if (in_city) {
		// calcamento: pedras miudas e irregulares sobre terra batida
		float row = floor(p.y / 4.0);
		float cx = p.x + h21(vec2(row, 5.0)) * 9.0;
		float w = 5.0 + floor(h21(vec2(row, floor(cx / 24.0))) * 3.0);
		vec2 cc = vec2(floor(cx / w), row);
		vec2 f = vec2(mod(cx, w), mod(p.y, 4.0));
		float b = 0.88 + 0.16 * h21(cc);
		vec3 earth = mix(dirt[1], dirt[2], step(0.5, n + (d - 0.5) * 0.3));
		vec3 stone = mix(earth, vec3(0.56, 0.54, 0.54), 0.66) * b;
		if (f.x < 1.0 || f.y < 1.0) stone *= 0.86;
		else if (f.y < 2.0 && h21(cc + 3.0) > 0.5) stone *= 1.08;
		if (n + (h21(cc) - 0.5) * 0.35 < 0.42) stone = earth * (0.94 + 0.1 * h21(floor(p / 2.0)));
		stone *= 0.9 + 0.2 * floor(vn(q / 60.0 + 4.0) * 4.0 + d) / 4.0;
		if (cover > 0.0 && n * 0.8 + d * 0.3 < cover * 0.7) stone = mix(stone, vec3(0.86, 0.91, 0.97), 0.7);
		c = stone;
	}
	if (walls && moat > 0.0) {
		float dx = wx - p.x;
		float m = in_city ? -1.0 : (p.y < corner_y ? dx * 0.5 : p.y - corner_y);
		if (p.y >= corner_y && p.x < wall_mid + (corner_y - 386.0) * 2.0) m = max((wall_mid + (corner_y - 386.0) * 2.0 - p.x) * 0.5, p.y - corner_y);
		m += (vn(q / 8.0) - 0.5) * 2.0;
		float a = 7.0, b2 = 7.0 + moat;
		bool bridge = abs(p.y - gate_y - 3.0 - dx * 0.05) < 11.0 && p.y < corner_y;
		if (m > a - 2.0 && m < b2 + 2.0) {
			if (bridge && m > a - 2.0) {
				c = mod(p.x, 6.0) < 1.0 ? vec3(0.20, 0.13, 0.10) : vec3(0.42, 0.29, 0.19) * (0.85 + 0.3 * h21(vec2(floor(p.x / 6.0), 1.0)));
				if (abs(abs(p.y - gate_y - 3.0 - dx * 0.05) - 10.0) < 1.0) c = vec3(0.26, 0.17, 0.12);
			} else if (m < a || m > b2) c = dirt[0] * 0.8;
			else {
				float w = vn(vec2(p.x / 15.0 + t * 0.25, p.y / 3.0)) * 0.6 + vn(vec2(p.x / 6.0 - t * 0.35, p.y / 2.0)) * 0.4;
				c = w > 0.66 ? vec3(0.45, 0.66, 0.78) : (w + d * 0.2 > 0.55 ? vec3(0.20, 0.38, 0.52) : vec3(0.13, 0.26, 0.40));
				if (m < a + 3.0) c *= 0.72;
			}
		}
		// sombra projetada pela muralha
		if (!in_city && m >= 0.0 && m < 6.0) c *= 0.66;
	}
	if (wet > 0.0) {
		float pud = vn(q / 40.0 + 20.0);
		if (pud > 0.7) c = mix(c, vec3(0.42, 0.50, 0.60), 0.30 * wet);
		c *= 1.0 - 0.16 * wet;
	}
	if (clouds > 0.0) {
		float s = vn(vec2(p.x / 210.0 - t * 0.05, p.y / 60.0));
		c *= 1.0 - clouds * 0.18 * step(0.56 + d * 0.03, s);
	}
	c *= mix(0.90, 1.0, smoothstep(0.0, 0.12, depth));
	float a = 1.0;
	if (feather > 0.0) a = step(d, (yy - feather * 0.25 * vn(vec2(p.x / 40.0, 9.0))) / feather + (vn(vec2(p.x / 26.0, p.y / 5.0)) - 0.5) * 0.7);
	COLOR = vec4(c, a) * tint;
}
