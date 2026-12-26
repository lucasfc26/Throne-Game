shader_type canvas_item;
// Troca a rampa-chave magenta (R==B, G==0) pela cor do reino, preservando os 5 tons.
uniform vec4 team : source_color = vec4(0.24, 0.43, 0.85, 1.0);
uniform vec4 flash : source_color = vec4(1.0, 1.0, 1.0, 0.0);

// Em fragment(), COLOR ja vem multiplicado pela textura; guardamos so a modulacao do vertice.
varying vec4 tint;

void vertex() {
	tint = COLOR;
}

void fragment() {
	vec4 c = texture(TEXTURE, UV);
	if (c.g < 0.02 && c.r > 0.1 && abs(c.r - c.b) < 0.02) {
		float k = c.r;
		vec3 dark = team.rgb * vec3(0.32, 0.30, 0.42);
		vec3 light = mix(team.rgb, vec3(1.0, 0.97, 0.85), 0.32);
		c.rgb = k < 0.8 ? mix(dark, team.rgb, clamp((k - 0.2) / 0.6, 0.0, 1.0)) : mix(team.rgb, light, (k - 0.8) / 0.2);
	}
	c.rgb = mix(c.rgb, flash.rgb, flash.a);
	COLOR = c * tint;
}
