// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from "react";
import logo from "@/assets/logo.svg?raw";

/** The 8×8 Bayer matrix, as thresholds between 0 and 1. */
const bayer = [
	0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
	14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
	51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
	61, 29, 53, 21,
].map((value) => (value + 0.5) / 64);

const FRAME = 1000 / 12;
/** Wider lines between the faces, so a whole row of dots stays empty there. */
const source = `data:image/svg+xml,${encodeURIComponent(
	logo.replace('stroke-width="1"', 'stroke-width="2.4"'),
)}`;

/** The logo, large and drawn in rounded dots that a slow light passes over. Purely decorative. */
export function DitherLogo() {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const canvas = ref.current;
		return canvas ? animate(canvas) : undefined;
	}, []);
	return (
		<canvas ref={ref} data-dither="" className="absolute inset-0 size-full" />
	);
}

/** The fills of the logo file, in the order of the colours that replace them. */
const faces = [
	[0xdd, 0x48, 0x14],
	[0x33, 0x33, 0x33],
	[0x88, 0x88, 0x88],
	[0xcd, 0xcd, 0xcd],
] as const;

interface Dot {
	x: number;
	y: number;
	/** Place in the Bayer matrix. */
	threshold: number;
	/** Place along the light, from the top left. */
	along: number;
	color: string;
	large?: boolean;
}

function animate(canvas: HTMLCanvasElement): (() => void) | undefined {
	const host = canvas.parentElement;
	const context = canvas.getContext("2d");
	if (!host || !context) return;
	const still = window.matchMedia("(prefers-reduced-motion: reduce)");
	const image = new Image();
	image.src = source;
	let dots: Dot[] = [];
	let sprites = new Map<string, HTMLCanvasElement>();
	let cell = 0;
	let request = 0;
	let timer = 0;
	let last = 0;

	const paint = (time: number) => {
		const phase = still.matches ? 0.9 : time / 1600;
		for (const dot of dots) {
			const tone = 0.62 + 0.42 * Math.sin(dot.along - phase);
			const large = tone > dot.threshold;
			// Only the dots that change are drawn again.
			if (large === dot.large) continue;
			dot.large = large;
			const sprite = sprites.get(`${dot.color} ${large}`);
			context.clearRect(dot.x, dot.y, cell, cell);
			if (sprite) context.drawImage(sprite, dot.x, dot.y);
		}
	};

	// Sleep between frames rather than wake at the screen's rate to skip most of them.
	const tick = (time: number) => {
		last = time;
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

	const build = () => {
		const { clientWidth, clientHeight } = host;
		if (!clientWidth || !clientHeight || !image.complete) return;
		const scale = Math.max(1, window.devicePixelRatio || 1);
		canvas.width = Math.round(clientWidth * scale);
		canvas.height = Math.round(clientHeight * scale);
		const ratio = 175.2 / 162;
		const width = Math.min(clientWidth * 0.76, clientHeight * 0.8 * ratio, 720);
		cell = Math.max(2, Math.round((width < 300 ? 2.5 : 4) * scale));
		dots = sample(image, canvas, width * scale, (width * scale) / ratio, cell);
		sprites = new Map();
		for (const color of new Set(dots.map((dot) => dot.color)))
			for (const large of [true, false])
				sprites.set(`${color} ${large}`, draw(color, cell, large ? 0.84 : 0.5));
		paint(last);
		play();
	};

	image.addEventListener("load", build);
	const resize = new ResizeObserver(build);
	resize.observe(host);
	// The theme is a class on the document, and the colours follow it.
	const theme = new MutationObserver(build);
	theme.observe(document.documentElement, { attributeFilter: ["class"] });
	document.addEventListener("visibilitychange", play);
	still.addEventListener("change", play);
	return () => {
		stop();
		image.removeEventListener("load", build);
		resize.disconnect();
		theme.disconnect();
		document.removeEventListener("visibilitychange", play);
		still.removeEventListener("change", play);
	};
}

/** One rounded dot, drawn once and then copied. */
function draw(color: string, cell: number, share: number): HTMLCanvasElement {
	const sprite = document.createElement("canvas");
	sprite.width = cell;
	sprite.height = cell;
	const context = sprite.getContext("2d");
	if (!context) return sprite;
	const size = cell * share;
	context.fillStyle = color;
	context.beginPath();
	context.roundRect((cell - size) / 2, (cell - size) / 2, size, size, size / 3);
	context.fill();
	return sprite;
}

/** One dot per cell of the grid that falls on a face of the logo, in the colour of that face. */
function sample(
	image: HTMLImageElement,
	{ width: across, height: down }: HTMLCanvasElement,
	width: number,
	height: number,
	cell: number,
): Dot[] {
	const columns = Math.round(width / cell);
	const rows = Math.round(height / cell);
	const probe = document.createElement("canvas");
	// Three readings a side, of which the middle one counts, keep the edges sharp.
	probe.width = columns * 3;
	probe.height = rows * 3;
	const context = probe.getContext("2d", { willReadFrequently: true });
	if (!context) return [];
	context.drawImage(image, 0, 0, probe.width, probe.height);
	const { data } = context.getImageData(0, 0, probe.width, probe.height);
	const root = getComputedStyle(document.documentElement);
	const dark = document.documentElement.classList.contains("dark");
	const colors = [
		root.getPropertyValue("--primary").trim(),
		...(dark
			? ["#565656", "#929292", "#e2e2e2"]
			: ["#333333", "#888888", "#c4c4c4"]),
	];
	const left = Math.round((across - columns * cell) / 2);
	const top = Math.round((down - rows * cell) / 2);
	const dots: Dot[] = [];
	/** Which face a cell falls on; -1 between two faces, on a white line or outside. */
	const faceAt = (x: number, y: number) => {
		if (x < 0 || y < 0 || x >= columns || y >= rows) return -1;
		const at = ((y * 3 + 1) * probe.width + x * 3 + 1) * 4;
		const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(at, at + 4);
		if (alpha < 200) return -1;
		return faces.findIndex(
			([r, g, b]) =>
				Math.abs(red - r) + Math.abs(green - g) + Math.abs(blue - b) < 40,
		);
	};
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < columns; x++) {
			const face = faceAt(x, y);
			const color = colors[face];
			// The blend along an edge can look like another face: a real one has neighbours.
			const real =
				(faceAt(x - 1, y) === face || faceAt(x + 1, y) === face) &&
				(faceAt(x, y - 1) === face || faceAt(x, y + 1) === face);
			if (!color || !real) continue;
			dots.push({
				x: left + x * cell,
				y: top + y * cell,
				threshold: bayer[(y & 7) * 8 + (x & 7)] ?? 1,
				along: ((x + y) / (columns + rows)) * 7,
				color,
			});
		}
	}
	return dots;
}
