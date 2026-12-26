shader_type canvas_item;
// Ceu em faixas pontilhadas, sol, nuvens e serras ao longe.
uniform vec2 size_px = vec2(640.0, 150.0);
uniform vec4 sky_top : source_color = vec4(0.23, 0.42, 0.66, 1.0);
uniform vec4 sky_low : source_color = vec4(0.93, 0.80, 0.62, 1.0);
uniform vec4 ridge_far : source_color = vec4(0.45, 0.52, 0.66, 1.0);
uniform vec4 ridge_near : source_color = vec4(0.27, 0.40, 0.44, 1.0);
uniform float clouds = 0.5;
uniform float pan = 0.0;
uniform float sun = 1.0;
uniform sampler2D noise : repeat_enable, filter_linear;
float ridge(float x, float s) {
	return texture(noise, vec2(x * 0.0016 * s, 0.13 * s)).r * 0.7 + texture(noise, vec2(x * 0.006 * s, 0.57)).r * 0.3;
}
void fragment() {
	vec2 p = floor(UV * size_px);
	float bayer = mod(p.x + 2.0 * mod(p.y, 2.0), 4.0) / 4.0 - 0.375;
	float t = clamp(floor((p.y / size_px.y) * 9.0 + bayer) / 8.0, 0.0, 1.0);
	vec3 c = mix(sky_top.rgb, sky_low.rgb, t);
	float d = length(p - vec2(size_px.x * 0.80 - pan * 0.05, size_px.y - 118.0));
	if (d < 11.0) c = mix(c, vec3(1.0, 0.94, 0.72), sun);
	else if (d < 17.0 + bayer * 6.0) c = mix(c, vec3(1.0, 0.90, 0.66), 0.4 * sun);
	vec2 q = vec2((p.x + pan * 0.15) / 380.0 + TIME * 0.004, p.y / 120.0);
	float n = texture(noise, q).r * 0.65 + texture(noise, vec2((p.x + pan * 0.2) / 150.0 + TIME * 0.006, p.y / 60.0 + 0.4)).r * 0.35;
	float k = smoothstep(0.72 - clouds * 0.3, 0.80 - clouds * 0.3, n + bayer * 0.05);
	vec3 puff = mix(vec3(0.98, 0.95, 0.90), vec3(0.74, 0.76, 0.84), step(0.5, texture(noise, q + vec2(0.0, 0.06)).r));
	c = mix(c, mix(sky_low.rgb, puff, 0.6), k * 0.85);
	float h1 = size_px.y - 18.0 - ridge(p.x + pan * 0.25, 1.0) * 62.0;
	float h2 = size_px.y - 6.0 - ridge(p.x + 300.0 + pan * 0.4, 1.7) * 44.0;
	if (p.y > h1) c = mix(ridge_far.rgb, sky_low.rgb, clamp(floor((p.y - h1) / 14.0 + bayer) * 0.12, 0.0, 0.5)) + (p.y < h1 + 7.0 + bayer * 5.0 ? 0.16 : 0.0);
	if (p.y > h2) c = mix(ridge_near.rgb, ridge_far.rgb, clamp(floor((p.y - h2) / 12.0 + bayer) * 0.12, 0.0, 0.4));
	COLOR = vec4(c, 1.0);
}
