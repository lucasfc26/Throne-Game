shader_type canvas_item;
// Vida nas camadas do menu: bandeiras ao vento, janelas que tremulam e reflexos na agua. Coordenadas em texels da camada.
uniform vec4 flags[12];
uniform int flag_count = 0;
uniform float ripple = 0.0;
uniform float windows = 0.0;

void fragment() {
	vec2 res = 1.0 / TEXTURE_PIXEL_SIZE;
	vec2 p = floor(UV * res);
	vec2 q = p;
	for (int i = 0; i < flag_count; i++) {
		vec4 f = flags[i];
		if (p.x >= f.x && p.x < f.x + f.z && p.y >= f.y && p.y < f.y + f.w) {
			float t = (p.x - f.x) / f.z;
			q.y += floor(sin(p.x * 0.62 - TIME * 6.5 + f.x) * (0.4 + 1.6 * t) + 0.5);
		}
	}
	if (ripple > 0.0) {
		q.x += floor(sin(p.y * 1.7 + TIME * 1.5) * ripple * clamp(p.y / res.y * 2.0, 0.0, 1.0) + 0.5);
	}
	vec4 c = texture(TEXTURE, (q + 0.5) * TEXTURE_PIXEL_SIZE);
	if (windows > 0.0 && c.r > 0.75 && c.g > 0.42 && c.b < 0.62 && c.r - c.b > 0.3) {
		vec2 cell = floor(p / vec2(9.0, 12.0));
		float h = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5);
		c.rgb *= 1.0 - windows * (0.5 + 0.5 * sin(TIME * (1.5 + h * 4.0) + h * 40.0)) * step(0.35, h);
	}
	COLOR = c;
}
