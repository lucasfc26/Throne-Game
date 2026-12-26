shader_type canvas_item;
// Terras exploradas fora de visao: veu frio e escuro com transicao suave e pontilhada.
uniform sampler2D vis_tex : filter_linear, repeat_disable;
uniform vec2 map_size = vec2(1.0);
uniform vec4 veil : source_color = vec4(0.13, 0.15, 0.22, 0.50);
void fragment() {
	vec2 p = floor(UV * map_size * 16.0);
	float v = texture(vis_tex, (p + 0.5) / 16.0 / map_size).r;
	float d = mod(p.x + p.y, 2.0) * 0.08;
	float a = 1.0 - smoothstep(0.35, 0.85, v + d);
	COLOR = vec4(veil.rgb, veil.a * floor(a * 5.0 + 0.5) / 5.0);
}
