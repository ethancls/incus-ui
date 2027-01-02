// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

export interface Size {
	width: number;
	height: number;
}

export interface Area extends Size {
	x: number;
	y: number;
}

export type Edit =
	| { kind: "turn"; right: boolean }
	| { kind: "flip"; across: boolean }
	| { kind: "crop"; area: Area }
	| { kind: "resize"; size: Size };

/** More than this, some browsers draw nothing and say nothing. */
export const MAX_SIDE = 16_384;
export const MAX_PIXELS = 64_000_000;

export const fits = ({ width, height }: Size) =>
	width > 0 &&
	height > 0 &&
	Math.max(width, height) <= MAX_SIDE &&
	width * height <= MAX_PIXELS;

export function sizeAfter({ width, height }: Size, edit: Edit): Size {
	switch (edit.kind) {
		case "turn":
			return { width: height, height: width };
		case "flip":
			return { width, height };
		case "crop":
			return { width: edit.area.width, height: edit.area.height };
		case "resize":
			return edit.size;
	}
}

/** Draws a picture with one change. The picture itself stays as it is. */
export function draw(
	picture: HTMLImageElement | HTMLCanvasElement,
	edit: Edit,
): HTMLCanvasElement {
	const from = pictureSize(picture);
	const canvas = document.createElement("canvas");
	const size = sizeAfter(from, edit);
	canvas.width = size.width;
	canvas.height = size.height;
	const pen = canvas.getContext("2d");
	if (!pen) throw new Error("no canvas");
	pen.imageSmoothingQuality = "high";
	if (edit.kind === "crop") {
		pen.drawImage(picture, -edit.area.x, -edit.area.y);
		return canvas;
	}
	if (edit.kind === "resize") {
		pen.drawImage(picture, 0, 0, size.width, size.height);
		return canvas;
	}
	pen.translate(size.width / 2, size.height / 2);
	if (edit.kind === "turn") pen.rotate(((edit.right ? 1 : -1) * Math.PI) / 2);
	else pen.scale(edit.across ? -1 : 1, edit.across ? 1 : -1);
	pen.drawImage(picture, -from.width / 2, -from.height / 2);
	return canvas;
}

export const pictureSize = (
	picture: HTMLImageElement | HTMLCanvasElement,
): Size =>
	picture instanceof HTMLImageElement
		? { width: picture.naturalWidth, height: picture.naturalHeight }
		: { width: picture.width, height: picture.height };

/** The file of a picture, or nothing when this browser cannot write that format. */
export const encodePicture = (
	canvas: HTMLCanvasElement,
	{ type, quality }: { type: string; quality?: number },
) =>
	new Promise<Blob | undefined>((done) =>
		canvas.toBlob(
			// A browser that lacks a format writes a PNG in its place.
			(blob) => done(blob?.type === type ? blob : undefined),
			type,
			quality,
		),
	);

/** Moves the sides of an area that `grip` names, such as "nw", or all of it. */
export function dragArea(
	area: Area,
	grip: string,
	dx: number,
	dy: number,
	{ width, height }: Size,
): Area {
	const within = (value: number, low: number, high: number) =>
		Math.round(Math.min(high, Math.max(low, value)));
	if (!grip)
		return {
			...area,
			x: within(area.x + dx, 0, width - area.width),
			y: within(area.y + dy, 0, height - area.height),
		};
	let { x: left, y: top } = area;
	let right = left + area.width;
	let bottom = top + area.height;
	if (grip.includes("w")) left = within(left + dx, 0, right - 1);
	if (grip.includes("e")) right = within(right + dx, left + 1, width);
	if (grip.includes("n")) top = within(top + dy, 0, bottom - 1);
	if (grip.includes("s")) bottom = within(bottom + dy, top + 1, height);
	return { x: left, y: top, width: right - left, height: bottom - top };
}

/** A name for a copy that no file of the folder has. */
export function copyName(name: string, taken: readonly string[]) {
	const dot = name.lastIndexOf(".");
	const [stem, end] =
		dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
	let turn = 2;
	while (taken.includes(`${stem}-${turn}${end}`)) turn++;
	return `${stem}-${turn}${end}`;
}
