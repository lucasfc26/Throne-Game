shader_type canvas_item;
// Sombras de nuvens deslizando sobre o mundo.
uniform sampler2D noise : repeat_enable, filter_linear;
uniform vec2 map_px = vec2(1024.0);
uniform float amount = 0.16;
uniform float cover = 0.56;
void fragment() {
	vec2 p = floor(UV * map_px / 2.0) * 2.0;
	float n = texture(noise, p / 900.0 + vec2(TIME * 0.006, TIME * 0.002)).r * 0.65 + texture(noise, p / 380.0 + vec2(TIME * 0.009, -TIME * 0.001)).r * 0.35;
	float a = smoothstep(cover, cover + 0.10, n);
	COLOR = vec4(0.05, 0.07, 0.16, floor(a * 4.0 + 0.5) / 4.0 * amount);
}
