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

/* One pixel of the canvas is one dot. Slow waves of noise give each a tone, which an
   ordered 8x8 matrix turns into a few flat levels. */
const fragment = `
precision highp float;
uniform vec2 size;
uniform vec4 place;
uniform vec2 pointer;
uniform float time;
uniform vec3 ink;
uniform float veil;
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
	wave += 0.35 * exp(-dot(dot_ - pointer, dot_ - pointer) / 900.0);
	float threshold = bayer(floor(dot_));

	vec2 at = (dot_ - place.xy) / place.zw;
	vec4 face = vec4(0.0);
	if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) face = texture2D(faces, at);
	if (face.a > 0.5) {
		// The white lines between the faces stay empty.
		if (min(face.r, min(face.g, face.b)) > 0.97) { gl_FragColor = vec4(0.0); return; }
		float level = floor(wave * 3.0 + threshold) / 3.0;
		float alpha = mix(0.28, 1.0, clamp(level, 0.0, 1.0));
		gl_FragColor = vec4(face.rgb * alpha, alpha);
		return;
	}
	// Around the logo the same waves go on, barely visible, and fade away from it.
	float away = length((at - 0.5) * vec2(1.0, 0.95));
	float tone = wave * (1.0 - smoothstep(0.35, 1.05, away)) * 0.8;
	float alpha = tone > threshold ? veil : 0.0;
	gl_FragColor = vec4(ink * alpha, alpha);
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

/** The logo file in the colours of the theme, without smoothing: a dot belongs to one face. */
function coloured(dark: boolean, primary: string): string {
	const fills: Record<string, string> = {
		"#dd4814": primary,
		"#333333": dark ? "#747474" : "#262626",
		"#888888": dark ? "#a0a0a0" : "#6e6e6e",
		"#cdcdcd": dark ? "#ececec" : "#a6a6a6",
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

function program(gl: WebGLRenderingContext): WebGLProgram | undefined {
	const made = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, vertex],
		[gl.FRAGMENT_SHADER, fragment],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(made, shader);
	}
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
	const host = canvas.parentElement;
	const gl = canvas.getContext("webgl", { antialias: false });
	const shader = gl && program(gl);
	if (!host || !gl || !shader) return;
	// biome-ignore lint/correctness/useHookAtTopLevel: A WebGL call, not a hook.
	gl.useProgram(shader);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		gl.STATIC_DRAW,
	);
	const corner = gl.getAttribLocation(shader, "corner");
	gl.enableVertexAttribArray(corner);
	gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
	gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
	for (const [name, value] of [
		[gl.TEXTURE_MIN_FILTER, gl.NEAREST],
		[gl.TEXTURE_MAG_FILTER, gl.NEAREST],
		[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
		[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
	] as const)
		gl.texParameteri(gl.TEXTURE_2D, name, value);
	const uniform = (name: string) => gl.getUniformLocation(shader, name);
	const now = uniform("time");
	const pointer = uniform("pointer");

	const still = window.matchMedia("(prefers-reduced-motion: reduce)");
	const image = new Image();
	let ready = false;
	let request = 0;
	let timer = 0;

	const paint = (time: number) => {
		if (!ready) return;
		gl.uniform1f(now, 40 + time / 1000);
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

	const fit = () => {
		const { clientWidth, clientHeight } = host;
		if (!clientWidth || !clientHeight) return;
		const columns = Math.ceil(clientWidth / DOT);
		const rows = Math.ceil(clientHeight / DOT);
		canvas.width = columns;
		canvas.height = rows;
		canvas.style.width = `${columns * DOT}px`;
		canvas.style.height = `${rows * DOT}px`;
		gl.viewport(0, 0, columns, rows);
		// The logo runs off the right edge.
		const wide = window.innerWidth >= WIDE;
		const width = wide
			? Math.max(columns * 0.62, rows * 0.95)
			: Math.min(columns * 0.9, rows * 1.04);
		const height = (width * 162) / 175.2;
		const left = wide ? columns * 0.53 : columns - width * 0.72;
		gl.uniform2f(uniform("size"), columns, rows);
		gl.uniform4f(uniform("place"), left, (rows - height) / 2, width, height);
		gl.uniform2f(pointer, -9999, -9999);
		play();
	};
	const dress = () => {
		const dark = document.documentElement.classList.contains("dark");
		const root = getComputedStyle(document.documentElement);
		gl.uniform3f(
			uniform("ink"),
			...channels(root.getPropertyValue("--foreground")),
		);
		gl.uniform1f(uniform("veil"), dark ? 0.07 : 0.06);
		image.src = coloured(dark, root.getPropertyValue("--primary").trim());
	};
	const load = () => {
		const { naturalWidth, naturalHeight } = image;
		const flat = document.createElement("canvas");
		flat.width = naturalWidth;
		flat.height = naturalHeight;
		flat.getContext("2d")?.drawImage(image, 0, 0);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, flat);
		ready = true;
		play();
	};
	const point = (event: PointerEvent) => {
		const box = canvas.getBoundingClientRect();
		gl.uniform2f(
			pointer,
			(event.clientX - box.left) / DOT,
			(event.clientY - box.top) / DOT,
		);
	};

	image.addEventListener("load", load);
	const resize = new ResizeObserver(fit);
	resize.observe(host);
	// The theme is a class on the document, and the colours follow it.
	const theme = new MutationObserver(dress);
	theme.observe(document.documentElement, { attributeFilter: ["class"] });
	document.addEventListener("visibilitychange", play);
	window.addEventListener("pointermove", point, { passive: true });
	still.addEventListener("change", play);
	dress();
	return () => {
		stop();
		image.removeEventListener("load", load);
		resize.disconnect();
		theme.disconnect();
		document.removeEventListener("visibilitychange", play);
		window.removeEventListener("pointermove", point);
		still.removeEventListener("change", play);
	};
}
