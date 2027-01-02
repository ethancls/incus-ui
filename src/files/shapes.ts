// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** What a browser can show by itself, told from the bytes and never from the server. */
export type Shape =
	| { kind: "image"; type: string }
	| { kind: "pdf" }
	| { kind: "media"; media: "audio" | "video" };

const ascii = (bytes: Uint8Array, from: number, length: number) =>
	String.fromCharCode(...bytes.subarray(from, from + length));

const image = (type: string): Shape => ({ kind: "image", type });
const media = (kind: "audio" | "video"): Shape => ({
	kind: "media",
	media: kind,
});

/** The names only settle what the same container holds: a sound or a film. */
export function shapeOf(bytes: Uint8Array, name: string): Shape | undefined {
	const at = (from: number, text: string) =>
		ascii(bytes, from, text.length) === text;
	const end = name.split(".").pop()?.toLowerCase() ?? "";
	if (bytes[0] === 0x89 && at(1, "PNG\r\n")) return image("image/png");
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
		return image("image/jpeg");
	if (at(0, "GIF87a") || at(0, "GIF89a")) return image("image/gif");
	if (at(0, "RIFF") && at(8, "WEBP")) return image("image/webp");
	if (at(0, "RIFF") && at(8, "WAVE")) return media("audio");
	if (at(0, "\0\0\x01\0") && bytes[4] && !bytes[5])
		return image("image/x-icon");
	if (at(0, "BM") && at(6, "\0\0\0\0")) return image("image/bmp");
	if (at(4, "ftyp")) {
		const brand = ascii(bytes, 8, 4);
		if (brand === "avif" || brand === "avis") return image("image/avif");
		if (/^(hei|hev|mif|msf)/.test(brand)) return undefined;
		return media(/^M4[AB]/.test(brand) ? "audio" : "video");
	}
	if (at(0, "%PDF-")) return { kind: "pdf" };
	if (at(0, "OggS")) return media(end === "ogv" ? "video" : "audio");
	if (at(0, "\x1a\x45\xdf\xa3"))
		return media(end === "weba" || end === "mka" ? "audio" : "video");
	if (at(0, "fLaC") || (at(0, "ID3") && (bytes[3] ?? 32) < 16))
		return media("audio");
	// A sound without a header starts with a few set bits, as other files may.
	if (
		/^(mp3|aac)$/.test(end) &&
		bytes[0] === 0xff &&
		((bytes[1] ?? 0) & 0xe0) === 0xe0
	)
		return media("audio");
	return undefined;
}

/** A drawing is a text that a browser shows as an image. */
export function isDrawing(text: string) {
	let rest = text.slice(0, 8192).trimStart();
	// Step by step: one expression for all of it could be made to run for ever.
	for (;;) {
		const end = rest.startsWith("<!--")
			? "-->"
			: /^<[?!]/.test(rest)
				? ">"
				: undefined;
		if (!end) return /^<svg[\s>]/.test(rest);
		const at = rest.indexOf(end);
		if (at < 0) return false;
		rest = rest.slice(at + end.length).trimStart();
	}
}

const number = (bytes: Uint8Array, at: number, little = false) =>
	new DataView(bytes.buffer, bytes.byteOffset).getUint32(at, little);

/** The names of the parts of a PNG or a WebP, as far as its pixels. */
function partsOf(bytes: Uint8Array, type: string) {
	const png = type === "image/png";
	const names = new Set<string>();
	let at = png ? 8 : 12;
	while (at + 8 <= bytes.length && names.size < 64) {
		const name = ascii(bytes, png ? at + 4 : at, 4);
		names.add(name);
		if (name === "IDAT") break;
		const length = number(bytes, png ? at : at + 4, !png);
		at += png ? length + 12 : length + 8 + (length % 2);
	}
	return names;
}

/** How a picture is written again, or nothing when that would lose some of it. */
export function writtenAs(
	bytes: Uint8Array,
	type: string,
): { type: string; quality?: number } | undefined {
	if (type === "image/jpeg") return { type, quality: 0.95 };
	if (type !== "image/png" && type !== "image/webp") return undefined;
	const parts = partsOf(bytes, type);
	// Only its first image would be left of a moving one.
	if (parts.has("acTL") || parts.has("ANIM")) return undefined;
	// A canvas holds 8 bits for each color.
	if (type === "image/png") return bytes[24] === 16 ? undefined : { type };
	return { type, quality: parts.has("VP8L") ? 1 : 0.95 };
}
