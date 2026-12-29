// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from "react";
import logo from "@/assets/logo.svg";

/** The 8×8 Bayer matrix, as thresholds between 0 and 1. */
const bayer = [
	0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
	14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
	51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
	61, 29, 53, 21,
].map((value) => (value + 0.5) / 64);

const frame = 1000 / 12;

/** The logo, large and redrawn in ordered dither. Purely decorative. */
export function DitherLogo() {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const canvas = ref.current;
		return canvas ? animate(canvas) : undefined;
	}, []);
	return (
		<canvas
			ref={ref}
			data-dither=""
			className="absolute top-0 left-0 [image-rendering:pixelated]"
		/>
	);
}

/** One cell of the grid: how dense its dots are, and in which colour. */
type Cell = {
	at: number;
	x: number;
	y: number;
	density: number;
	color: number;
};

function animate(canvas: HTMLCanvasElement): (() => void) | undefined {
	const host = canvas.parentElement;
	const context = canvas.getContext("2d");
	if (!host || !context) return;
	const still = window.matchMedia("(prefers-reduced-motion: reduce)");
	const image = new Image();
	image.src = logo;
	let cells: Cell[] = [];
	let pixels: ImageData | undefined;
	let request = 0;
	let timer = 0;
	let last = 0;

	const paint = (time: number) => {
		if (!pixels) return;
		const buffer = new Uint32Array(pixels.data.buffer);
		buffer.fill(0);
		const phase = still.matches ? 0 : time / 1100;
		for (const { at, x, y, density, color } of cells) {
			const wave = Math.sin((x + y) * 0.07 - phase);
			const threshold = bayer[(y & 7) * 8 + (x & 7)] ?? 1;
			if (density * (0.88 + 0.22 * wave) > threshold) buffer[at] = color;
		}
		context.putImageData(pixels, 0, 0);
	};

	// Sleep between frames rather than wake at the screen's rate to skip most of them.
	const tick = (time: number) => {
		last = time;
		paint(time);
		timer = window.setTimeout(() => {
			request = requestAnimationFrame(tick);
		}, frame);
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
		const { clientWidth: width, clientHeight: height } = host;
		if (!width || !height || !image.complete || !image.naturalWidth) return;
		const size = width < 640 && height < 320 ? 3 : 5;
		const columns = Math.ceil(width / size);
		const rows = Math.ceil(height / size);
		canvas.width = columns;
		canvas.height = rows;
		canvas.style.width = `${columns * size}px`;
		canvas.style.height = `${rows * size}px`;
		cells = sample(image, columns, rows);
		pixels = context.createImageData(columns, rows);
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

/** Turns any CSS colour into the little-endian pixel an ImageData holds. */
function pixel(css: string, alpha: number): number {
	const probe = document.createElement("canvas").getContext("2d");
	if (!probe) return 0;
	probe.fillStyle = css;
	probe.fillRect(0, 0, 1, 1);
	const [red = 0, green = 0, blue = 0] = probe.getImageData(0, 0, 1, 1).data;
	return ((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0;
}

function sample(
	image: HTMLImageElement,
	columns: number,
	rows: number,
): Cell[] {
	const probe = document.createElement("canvas");
	probe.width = columns;
	probe.height = rows;
	const context = probe.getContext("2d", { willReadFrequently: true });
	if (!context) return [];
	const ratio = image.naturalWidth / image.naturalHeight;
	const height = Math.min(rows * 0.82, (columns * 0.72) / ratio);
	const width = height * ratio;
	context.drawImage(
		image,
		(columns - width) / 2,
		(rows - height) / 2,
		width,
		height,
	);
	const { data } = context.getImageData(0, 0, columns, rows);
	const root = getComputedStyle(document.documentElement);
	const dark = document.documentElement.classList.contains("dark");
	const primary = root.getPropertyValue("--primary");
	const foreground = root.getPropertyValue("--foreground");
	const orange = pixel(primary, 255);
	const neutral = pixel(foreground, dark ? 215 : 230);
	const halo = pixel(primary, 90);
	const cells: Cell[] = [];
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < columns; x++) {
			const at = y * columns + x;
			const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(
				at * 4,
				at * 4 + 4,
			);
			if (alpha < 128) {
				// A faint glow of dots around the mark.
				const distance = Math.hypot(
					(x - columns / 2) / width,
					(y - rows / 2) / height,
				);
				const density = 0.14 * (1 - distance / 1.1);
				if (density > 0) cells.push({ at, x, y, density, color: halo });
				continue;
			}
			const light = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
			// The white edges between the faces stay empty, so the shape reads.
			if (light > 0.93) continue;
			if (red - blue > 80)
				cells.push({ at, x, y, density: 0.86, color: orange });
			else
				cells.push({
					at,
					x,
					y,
					density: dark ? 0.12 + 0.9 * light : 1.03 - 0.86 * light,
					color: neutral,
				});
		}
	}
	return cells;
}
