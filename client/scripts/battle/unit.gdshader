shader_type canvas_item;
// Igual ao team_color, com clarao de impacto e silhueta lidos da cor do vertice alternativa (sem quebrar o lote por boneco).
uniform vec4 team : source_color = vec4(0.24, 0.43, 0.85, 1.0);
uniform float flash = 0.0;
uniform float char_burn = 0.0;
varying vec4 tint;

void vertex() {
	tint = COLOR;
}

void fragment() {
	vec4 c = texture(TEXTURE, UV);
	// tolera tons escurecidos por fuligem nas pecas danificadas
	if (c.g < c.r * 0.27 && c.r > 0.1 && abs(c.r - c.b) < 0.02) {
		float k = c.r;
		vec3 dark = team.rgb * vec3(0.32, 0.30, 0.42);
		vec3 light = mix(team.rgb, vec3(1.0, 0.97, 0.85), 0.32);
		c.rgb = k < 0.8 ? mix(dark, team.rgb, clamp((k - 0.2) / 0.6, 0.0, 1.0)) : mix(team.rgb, light, (k - 0.8) / 0.2);
	}
	c.rgb = mix(c.rgb, vec3(1.0, 0.95, 0.85), flash);
	COLOR = c * tint;
}
