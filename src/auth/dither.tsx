// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from "react";
import logo from "@/assets/logo.svg?raw";

/** Side of one dot, in CSS pixels. */
const DOT = 3;
const FRAME = 1000 / 24;
/** From this width the logo stands beside the form instead of above it. */
const WIDE = 1024;

const vertex = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

/* First pass: one pixel is one dot. Slow waves of noise give each a tone, which an
   ordered 8x8 matrix turns into a few flat levels. */
const fragment = `
precision highp float;
uniform vec2 size;
uniform vec4 place;
uniform float time;
uniform vec3 ink;
uniform float veil;
uniform float reach;
uniform sampler2D faces;

float hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}
float noise(vec2 p) {
	vec2 cell = floor(p), at = fract(p);
	at = at * at * (3.0 - 2.0 * at);
	return mix(
		mix(hash(cell), hash(cell + vec2(1.0, 0.0)), at.x),
		mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), at.x),
		at.y);
}
float layers(vec2 p) {
	float sum = 0.0, weight = 0.5;
	for (int i = 0; i < 4; i++) {
		sum += weight * noise(p);
		p = p * 2.03 + 17.0;
		weight *= 0.5;
	}
	return sum / 0.9375;
}
float bayer2(vec2 p) { p = floor(mod(p, 2.0)); return fract(p.x * 0.5 + p.y * 0.75); }
float bayer(vec2 p) {
	return bayer2(p * 0.25) * 0.0625 + bayer2(p * 0.5) * 0.25 + bayer2(p);
}

void main() {
	vec2 dot_ = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
	vec2 p = dot_ / 150.0;
	float drift = time * 0.05;
	vec2 bend = vec2(layers(p + drift), layers(p + vec2(5.2, 1.3) - drift));
	float wave = layers(p * 1.3 + bend * 2.2 + vec2(-drift, drift * 0.6));
	wave = smoothstep(0.36, 0.64, wave);
	float threshold = bayer(floor(dot_));

	vec2 at = (dot_ - place.xy) / place.zw;
	if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) {
		// Texels: alpha 0 is outside the logo, ~0.5 the gaps between faces, 1 a
		// face. Outside falls through to the same veil as beyond the box.
		vec4 face = texture2D(faces, at);
		if (face.a >= 0.75) {
			float level = floor(wave * 3.0 + threshold) / 3.0;
			float alpha = mix(0.28, 1.0, clamp(level, 0.0, 1.0));
			gl_FragColor = vec4(face.rgb * alpha, alpha);
			return;
		}
		if (face.a >= 0.25) { gl_FragColor = vec4(0.0); return; }
	}
	// The same waves cover the whole page, barely visible, and fainter away from the logo.
	float away = length((at - 0.5) * vec2(1.0, 0.95));
	float near = 1.0 - smoothstep(0.35, reach, away);
	float tone = wave * mix(0.5, 1.0, near) * 0.8;
	float alpha = tone > threshold ? veil * mix(0.7, 1.0, near) : 0.0;
	gl_FragColor = vec4(ink * alpha, alpha);
}`;

/* Second pass: one pixel is one device pixel. Every dot spans the same whole number of
   them and gets the same rounded shape, so no pixel ratio can beat against the grid. */
const screen = `
precision highp float;
uniform vec2 size;
uniform float height;
uniform float cell;
uniform sampler2D dots;

void main() {
	vec2 pixel = vec2(gl_FragCoord.x, height - gl_FragCoord.y);
	vec2 index = floor(pixel / cell);
	// The dot and its gap, on a square three units wide.
	vec2 at = (pixel - index * cell) * 3.0 / cell - 1.5;
	vec2 corner = abs(at) - 0.4;
	float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - 0.9;
	float cover = clamp(0.5 - edge * cell / 3.0, 0.0, 1.0);
	vec2 from = vec2(index.x + 0.5, size.y - index.y - 0.5) / size;
	gl_FragColor = texture2D(dots, from) * cover;
}`;

/** The logo, large and drawn in a fine moving dither that spreads faintly around it. Purely decorative. */
export function DitherLogo() {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const canvas = ref.current;
		return canvas ? animate(canvas) : undefined;
	}, []);
	return <canvas ref={ref} data-dither="" className="dither" />;
}

/** The three greys of the logo, beside the theme's primary colour. */
function shades(dark: boolean): [string, string, string] {
	return dark
		? ["#5e5e5e", "#8c8c8c", "#b8b8b8"]
		: ["#262626", "#6e6e6e", "#a6a6a6"];
}

/** The logo file in the colours of the theme, without smoothing: a dot belongs to one face. */
function coloured(dark: boolean, primary: string): string {
	const [darkGrey, midGrey, lightGrey] = shades(dark);
	const fills: Record<string, string> = {
		"#dd4814": primary,
		"#333333": darkGrey,
		"#888888": midGrey,
		"#cdcdcd": lightGrey,
	};
	const file = logo
		.replace(/#(?:dd4814|333333|888888|cdcdcd)/g, (fill) => fills[fill] ?? fill)
		.replace(
			'stroke-width="1"',
			'stroke-width="1.3" shape-rendering="crispEdges"',
		)
		.replace("<svg ", '<svg width="1752" height="1620" ');
	return `data:image/svg+xml,${encodeURIComponent(file)}`;
}

type RGB = readonly [number, number, number];

function distance(
	red: number,
	green: number,
	blue: number,
	colour: RGB,
): number {
	const dr = red - colour[0];
	const dg = green - colour[1];
	const db = blue - colour[2];
	return dr * dr + dg * dg + db * db;
}

/**
 * Sorts every rasterised pixel into a face, a gap marker (alpha 128) or the
 * outside (alpha 0). Blends with the white stroke become gaps too, so no
 * near-white anti-aliased texel ever paints a bright dot.
 */
function classify(pixels: Uint8ClampedArray, palette: readonly RGB[]): void {
	const first = palette[0];
	if (!first) return;
	const white: RGB = [255, 255, 255];
	for (let at = 0; at < pixels.length; at += 4) {
		const alpha = pixels[at + 3] ?? 0;
		if (alpha < 24) {
			pixels[at] = 0;
			pixels[at + 1] = 0;
			pixels[at + 2] = 0;
			pixels[at + 3] = 0;
			continue;
		}
		const red = pixels[at] ?? 0;
		const green = pixels[at + 1] ?? 0;
		const blue = pixels[at + 2] ?? 0;
		let nearest = first;
		let nearestDistance = distance(red, green, blue, nearest);
		for (let index = 1; index < palette.length; index++) {
			const candidate = palette[index] ?? first;
			const candidateDistance = distance(red, green, blue, candidate);
			if (candidateDistance < nearestDistance) {
				nearest = candidate;
				nearestDistance = candidateDistance;
			}
		}
		if (distance(red, green, blue, white) < nearestDistance) {
			pixels[at] = 0;
			pixels[at + 1] = 0;
			pixels[at + 2] = 0;
			pixels[at + 3] = 128;
			continue;
		}
		pixels[at] = nearest[0];
		pixels[at + 1] = nearest[1];
		pixels[at + 2] = nearest[2];
		pixels[at + 3] = 255;
	}
}

function program(
	gl: WebGLRenderingContext,
	fragmentSource: string,
): WebGLProgram | undefined {
	const made = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, vertex],
		[gl.FRAGMENT_SHADER, fragmentSource],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(made, shader);
	}
	gl.bindAttribLocation(made, 0, "corner");
	gl.linkProgram(made);
	return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : undefined;
}

/** Any CSS colour as red, green and blue between 0 and 1. */
function channels(css: string): [number, number, number] {
	const probe = document.createElement("canvas").getContext("2d");
	if (!probe) return [0, 0, 0];
	probe.fillStyle = css;
	probe.fillRect(0, 0, 1, 1);
	const [red = 0, green = 0, blue = 0] = probe.getImageData(0, 0, 1, 1).data;
	return [red / 255, green / 255, blue / 255];
}

function animate(canvas: HTMLCanvasElement): (() => void) | undefined {
	const gl = canvas.getContext("webgl", { antialias: false });
	const field = gl && program(gl, fragment);
	const view = gl && program(gl, screen);
	if (!gl || !field || !view) return;
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		gl.STATIC_DRAW,
	);
	gl.enableVertexAttribArray(0);
	gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	const texture = (unit: number) => {
		gl.activeTexture(unit);
		gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
		for (const [name, value] of [
			[gl.TEXTURE_MIN_FILTER, gl.NEAREST],
			[gl.TEXTURE_MAG_FILTER, gl.NEAREST],
			[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
			[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
		] as const)
			gl.texParameteri(gl.TEXTURE_2D, name, value);
	};
	// The dots of a frame, drawn small and then enlarged by the second pass.
	texture(gl.TEXTURE1);
	const allocate = (width: number, height: number) => {
		gl.activeTexture(gl.TEXTURE1);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.RGBA,
			width,
			height,
			0,
			gl.RGBA,
			gl.UNSIGNED_BYTE,
			null,
		);
		gl.activeTexture(gl.TEXTURE0);
	};
	allocate(1, 1);
	const target = gl.createFramebuffer();
	gl.bindFramebuffer(gl.FRAMEBUFFER, target);
	gl.activeTexture(gl.TEXTURE1);
	gl.framebufferTexture2D(
		gl.FRAMEBUFFER,
		gl.COLOR_ATTACHMENT0,
		gl.TEXTURE_2D,
		gl.getParameter(gl.TEXTURE_BINDING_2D),
		0,
	);
	texture(gl.TEXTURE0);
	const uniform = (name: string) => gl.getUniformLocation(field, name);
	const shown = (name: string) => gl.getUniformLocation(view, name);
	// biome-ignore lint/correctness/useHookAtTopLevel: A WebGL call, not a hook.
	gl.useProgram(view);
	gl.uniform1i(shown("dots"), 1);
	const now = uniform("time");
	let columns = 0;
	let rows = 0;
	let clock = 0;

	const still = window.matchMedia("(prefers-reduced-motion: reduce)");
	const image = new Image();
	let palette: readonly RGB[] = [];
	let ready = false;
	let request = 0;
	let timer = 0;

	const paint = (time: number) => {
		clock = time;
		if (!ready || !columns) return;
		gl.bindFramebuffer(gl.FRAMEBUFFER, target);
		gl.viewport(0, 0, columns, rows);
		// biome-ignore lint/correctness/useHookAtTopLevel: A WebGL call, not a hook.
		gl.useProgram(field);
		gl.uniform1f(now, 40 + time / 1000);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.viewport(0, 0, canvas.width, canvas.height);
		// biome-ignore lint/correctness/useHookAtTopLevel: A WebGL call, not a hook.
		gl.useProgram(view);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	};
	// Sleep between frames rather than wake at the screen's rate to skip most of them.
	const tick = (time: number) => {
		paint(time);
		timer = window.setTimeout(() => {
			request = requestAnimationFrame(tick);
		}, FRAME);
	};
	const stop = () => {
		clearTimeout(timer);
		cancelAnimationFrame(request);
	};
	const play = () => {
		stop();
		if (still.matches) paint(0);
		else if (!document.hidden) request = requestAnimationFrame(tick);
	};

	/** Gives the canvas exactly the device pixels it covers, when the browser can tell. */
	let told: ResizeObserverSize | undefined;
	const layout = () => {
		const { clientWidth, clientHeight } = canvas;
		if (!clientWidth || !clientHeight) return;
		const ratio = window.devicePixelRatio || 1;
		// Emulated pixel ratios report the device box in CSS pixels: only trust it
		// when it agrees with the ratio.
		const pixels = (css: number, exact?: number) =>
			exact !== undefined && Math.abs(exact - css * ratio) <= ratio + 1
				? exact
				: Math.round(css * ratio);
		const width = pixels(clientWidth, told?.inlineSize);
		const height = pixels(clientHeight, told?.blockSize);
		const cell = Math.max(1, Math.round(DOT * ratio));
		canvas.width = width;
		canvas.height = height;
		columns = Math.ceil(width / cell);
		rows = Math.ceil(height / cell);
		allocate(columns, rows);
		// Wide screens run the logo off the right edge; narrow ones let it bleed
		// above the top edge and stop just before the sign-in header. Measured in
		// steps of DOT CSS pixels, so the logo keeps its size at any pixel ratio.
		const wide = window.innerWidth >= WIDE;
		const across = clientWidth / DOT;
		const down = clientHeight / DOT;
		const span = wide
			? Math.max(across * 0.62, down * 0.95)
			: Math.min(104, Math.max(64, across * 0.76));
		const tall = (span * 162) / 175.2;
		const left = wide ? across * 0.53 : across - span * 0.9;
		const top = wide ? (down - tall) / 2 : Math.min(6, 68 - tall);
		const scale = (DOT * ratio) / cell;
		// biome-ignore lint/correctness/useHookAtTopLevel: A WebGL call, not a hook.
		gl.useProgram(view);
		gl.uniform2f(shown("size"), columns, rows);
		gl.uniform1f(shown("height"), height);
		gl.uniform1f(shown("cell"), cell);
		// biome-ignore lint/correctness/useHookAtTopLevel: A WebGL call, not a hook.
		gl.useProgram(field);
		gl.uniform2f(uniform("size"), columns, rows);
		gl.uniform4f(
			uniform("place"),
			left * scale,
			top * scale,
			span * scale,
			tall * scale,
		);
		gl.uniform1f(uniform("reach"), wide ? 1.15 : 3.4);
		paint(clock);
		play();
	};
	const dress = () => {
		const dark = document.documentElement.classList.contains("dark");
		const root = getComputedStyle(document.documentElement);
		const primary = root.getPropertyValue("--primary").trim();
		palette = [primary, ...shades(dark)].map((css): RGB => {
			const [red = 0, green = 0, blue = 0] = channels(css);
			return [
				Math.round(red * 255),
				Math.round(green * 255),
				Math.round(blue * 255),
			];
		});
		// biome-ignore lint/correctness/useHookAtTopLevel: A WebGL call, not a hook.
		gl.useProgram(field);
		gl.uniform3f(
			uniform("ink"),
			...channels(root.getPropertyValue("--foreground")),
		);
		gl.uniform1f(uniform("veil"), dark ? 0.07 : 0.06);
		image.src = coloured(dark, primary);
	};
	const load = () => {
		const { naturalWidth, naturalHeight } = image;
		const flat = document.createElement("canvas");
		flat.width = naturalWidth;
		flat.height = naturalHeight;
		const sketch = flat.getContext("2d");
		if (!sketch) return;
		sketch.drawImage(image, 0, 0);
		const pixels = sketch.getImageData(0, 0, naturalWidth, naturalHeight);
		classify(pixels.data, palette);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.RGBA,
			naturalWidth,
			naturalHeight,
			0,
			gl.RGBA,
			gl.UNSIGNED_BYTE,
			new Uint8Array(pixels.data),
		);
		ready = true;
		play();
	};

	image.addEventListener("load", load);
	const resize = new ResizeObserver(([entry]) => {
		told = entry?.devicePixelContentBoxSize?.[0];
		layout();
	});
	try {
		resize.observe(canvas, { box: "device-pixel-content-box" });
	} catch {
		resize.observe(canvas);
	}
	// A zoom can keep the size in device pixels, and a new screen the size in CSS
	// pixels: the observer above then stays silent.
	let density: MediaQueryList | undefined;
	const zoomed = () => {
		watch();
		layout();
	};
	const watch = () => {
		density?.removeEventListener("change", zoomed);
		density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
		density.addEventListener("change", zoomed);
	};
	watch();
	window.addEventListener("resize", zoomed);
	// The theme is a class on the document, and the colours follow it.
	const theme = new MutationObserver(dress);
	theme.observe(document.documentElement, { attributeFilter: ["class"] });
	document.addEventListener("visibilitychange", play);
	still.addEventListener("change", play);
	dress();
	return () => {
		stop();
		image.removeEventListener("load", load);
		resize.disconnect();
		density?.removeEventListener("change", zoomed);
		window.removeEventListener("resize", zoomed);
		theme.disconnect();
		document.removeEventListener("visibilitychange", play);
		still.removeEventListener("change", play);
	};
}
