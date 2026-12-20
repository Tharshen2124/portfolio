/**
 * Shaders for the glowing figure. Every colour here is a display (sRGB) value
 * written straight to the canvas, so the gradients blend the way CSS ones do.
 */

export const vertexShader = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
	vLocal = position;
	vec4 world = modelMatrix * vec4(position, 1.0);
	vNormalW = normalize(mat3(modelMatrix) * normal);
	vViewDir = cameraPosition - world.xyz;
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const fragmentShader = /* glsl */ `
uniform float uTime;
uniform float uFade;
uniform vec2 uResolution;
uniform vec3 uBg;

varying vec3 vLocal;
varying vec3 vNormalW;
varying vec3 vViewDir;

#ifdef HEAD
uniform vec3 uEyeC[2];
uniform vec3 uEyeT[2];
uniform vec3 uEyeB[2];
uniform vec3 uEyeN[2];
uniform vec2 uEyeSize;
uniform vec2 uEyeShift;
uniform float uBlink;
uniform float uWink;
uniform float uHappy;

// Signed distance to an ellipse, close to exact near its edge (after Inigo Quilez).
// Inside, a simpler estimate does: only the edge needs to be exact, and the
// formula breaks down at the very centre.
float sdEllipse(vec2 p, vec2 r) {
	float k0 = length(p / r);
	if (k0 < 1.0) return (k0 - 1.0) * min(r.x, r.y);
	float k1 = length(p / (r * r));
	return k0 * (k0 - 1.0) / k1;
}

// Warm brown skin, crown to chin: deep cocoa, chestnut, copper round the eyes,
// caramel cheeks, a honey-gold chin where the light catches.
vec3 paint(vec3 q) {
	float s = clamp((q.y + 1.42) / 2.84, 0.0, 1.0);
	s += 0.025 * sin(uTime * 0.6 + q.x * 2.5 + q.z * 1.3);
	vec3 c = vec3(0.95, 0.70, 0.38);
	c = mix(c, vec3(0.82, 0.52, 0.29), smoothstep(0.02, 0.24, s));
	c = mix(c, vec3(0.70, 0.40, 0.23), smoothstep(0.24, 0.50, s));
	c = mix(c, vec3(0.55, 0.31, 0.20), smoothstep(0.50, 0.74, s));
	c = mix(c, vec3(0.42, 0.25, 0.20), smoothstep(0.72, 0.98, s));
	return c;
}
#else
// Soft colour spots, weighted and blended: a mesh gradient of browns over the
// shoulders, bronze at the neck, deeper cocoa and walnut out to the sides.
#define SPOT(cx, cy, r, c) { vec2 d = (p - vec2(cx, cy)) / (r); float w = exp(-dot(d, d)); acc += w * (c); wsum += w; }

vec3 paint(vec3 q) {
	float t = uTime * 0.35;
	vec2 p = q.xy;
	vec3 acc = vec3(0.0);
	float wsum = 1e-5;
	SPOT(0.0, -1.30, 0.50, vec3(0.86, 0.58, 0.33))
	SPOT(0.0, -2.00, 0.60, vec3(0.74, 0.45, 0.25))
	SPOT(-1.05, -2.52, 0.62, vec3(0.53, 0.31, 0.22))
	SPOT(0.95, -2.52, 0.58, vec3(0.80, 0.53, 0.30))
	SPOT(-2.2 + 0.15 * sin(t), -3.00, 0.80, vec3(0.47, 0.28, 0.20))
	SPOT(2.2, -3.00, 0.80, vec3(0.57, 0.36, 0.24))
	SPOT(0.45 + 0.3 * sin(t * 1.3), -3.30, 0.72, vec3(0.83, 0.59, 0.33))
	SPOT(-1.35, -3.85, 0.85, vec3(0.50, 0.31, 0.21))
	SPOT(1.50, -3.90, 0.85, vec3(0.60, 0.39, 0.26))
	SPOT(0.30 + 0.2 * sin(t * 0.8), -4.25, 0.80, vec3(0.70, 0.48, 0.30))
	SPOT(0.0, -5.40, 1.10, vec3(0.90, 0.72, 0.54))
	return acc / wsum;
}
#endif

void main() {
	vec3 n = normalize(vNormalW);
	vec3 v = normalize(vViewDir);
	float rim = 1.0 - clamp(dot(n, v), 0.0, 1.0);

	vec3 col = paint(vLocal);
	#ifdef HEAD
	float wash = 0.6;
	float thin = 0.5;
	#else
	float wash = 0.5;
	float thin = 0.6;
	#endif

	// A key light from the upper left keeps the form readable.
	vec3 light = normalize(vec3(-0.4, 0.55, 0.75));
	float key = dot(n, light) * 0.5 + 0.5;
	col *= 0.9 + 0.16 * key;
	#ifdef HEAD
	// A soft golden sheen where it glances off the head, the way light sits on skin.
	float sheen = pow(max(dot(reflect(-light, n), v), 0.0), 6.0);
	col += vec3(1.0, 0.80, 0.55) * sheen * 0.13;
	#endif

	// The glow: rich where the surface faces you, catching a warm golden light
	// toward the edge (so brown skin glows rather than greying out), then the page.
	vec3 rimLight = mix(vec3(1.0, 0.80, 0.56), uBg, 0.3);
	col = mix(col, rimLight, smoothstep(0.2, 1.0, rim) * wash);
	float alpha = 1.0 - smoothstep(0.5, 1.0, rim) * thin;

	#ifdef HEAD
	float eye = 0.0;
	float glow = 0.0;
	for (int i = 0; i < 2; i++) {
		vec3 d = vLocal - uEyeC[i];
		float facing = smoothstep(-0.35, -0.15, dot(d, uEyeN[i]));
		vec2 uv = vec2(dot(d, uEyeT[i]), dot(d, uEyeB[i])) - uEyeShift;

		float open = uBlink;
		if (i == 1) open *= 1.0 - 0.85 * uWink;
		vec2 size = uEyeSize * vec2(1.0 + 0.25 * (1.0 - open), max(open, 0.07));

		// Smiling: each eye narrows, widens a little and bends into a soft upward
		// arc, the way eyes crease in a smile. The oval is drawn in a bent space;
		// the bend levels off past the eye's tips so the halo doesn't trail down the cheeks.
		float h = uHappy;
		vec2 r = size * vec2(1.0 + 0.12 * h, 1.0 - 0.62 * h);
		float x = uv.x / r.x;
		float droop = (1.0 - exp(-x * x)) / (1.0 - exp(-1.0));
		float bend = 0.5 * uEyeSize.y * h;
		float centre = bend * (0.4 - droop) + 0.1 * uEyeSize.y * h;
		float shape = sdEllipse(vec2(uv.x, uv.y - centre), r);

		float aa = fwidth(shape);
		float inside = 1.0 - smoothstep(-aa, aa, shape);
		eye = max(eye, inside * facing);

		float halo = exp(-pow(max(shape, 0.0) / 0.06, 2.0));
		glow = max(glow, halo * (1.0 - inside) * facing * mix(0.35, 1.0, open));
	}
	col = mix(col, vec3(1.0, 0.97, 0.95), glow * 0.75);
	col = mix(col, vec3(1.0), eye);
	alpha = max(alpha, eye);
	#endif

	// Rising out of the floor: warming paler, then clear, along the bottom of the screen.
	float sy = gl_FragCoord.y / uResolution.y;
	vec3 floorTint = mix(vec3(0.96, 0.80, 0.62), uBg, 0.45);
	col = mix(mix(col, floorTint, 0.6), col, smoothstep(0.0, 0.22, sy));
	alpha *= smoothstep(0.0, 0.12, sy);

	gl_FragColor = vec4(col, alpha * uFade);
}
`;
