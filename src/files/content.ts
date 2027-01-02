// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

type Encoding = "utf-8" | "utf-16le" | "utf-16be" | "windows-1252";

/** How a text was written, to write it back the same way. */
export interface TextFormat {
	encoding: Encoding;
	/** The mark some programs put before the text. */
	mark: boolean;
	newline: "\n" | "\r\n" | "\r";
	/** Several kinds of line ends: each one stays as it is. */
	mixed: boolean;
}

export const encodingNames: Record<Encoding, string> = {
	"utf-8": "UTF-8",
	"utf-16le": "UTF-16 LE",
	"utf-16be": "UTF-16 BE",
	"windows-1252": "Windows-1252",
};

export const newlineNames = { "\n": "LF", "\r\n": "CRLF", "\r": "CR" };

const marks: [Encoding, number[]][] = [
	["utf-8", [0xef, 0xbb, 0xbf]],
	["utf-16le", [0xff, 0xfe]],
	["utf-16be", [0xfe, 0xff]],
];

const startsWith = (bytes: Uint8Array, start: readonly number[], at = 0) =>
	start.every((byte, index) => bytes[at + index] === byte);

/** Control characters that no text holds, apart from the escape of a colored log. */
const control = (byte: number) =>
	byte < 9 || (byte > 13 && byte < 32 && byte !== 27) || byte === 127;

/** How the bytes are to be read, or nothing when they are no text. */
export function encodingOf(
	bytes: Uint8Array,
	whole: boolean,
): Pick<TextFormat, "encoding" | "mark"> | undefined {
	const marked = marks.find(([, mark]) => startsWith(bytes, mark));
	const reads = (encoding: Encoding) => {
		try {
			// The last character of a part may be cut.
			new TextDecoder(encoding, { fatal: true }).decode(bytes, {
				stream: !whole,
			});
			return true;
		} catch {
			return false;
		}
	};
	if (marked)
		return reads(marked[0]) ? { encoding: marked[0], mark: true } : undefined;
	if (bytes.subarray(0, 8192).includes(0)) return undefined;
	if (reads("utf-8")) return { encoding: "utf-8", mark: false };
	return bytes.some(control)
		? undefined
		: { encoding: "windows-1252", mark: false };
}

const count = (text: string, part: string) => text.split(part).length - 1;

export function newlineOf(text: string): Pick<TextFormat, "newline" | "mixed"> {
	const both = count(text, "\r\n");
	const lf = count(text, "\n") - both;
	const cr = count(text, "\r") - both;
	const kinds = [both, lf, cr].filter(Boolean).length;
	if (kinds > 1) return { newline: "\n", mixed: true };
	return { newline: both ? "\r\n" : cr ? "\r" : "\n", mixed: false };
}

export function decodeText(
	bytes: Uint8Array,
): { text: string; format: TextFormat } | undefined {
	const read = encodingOf(bytes, true);
	if (!read) return undefined;
	// The decoder leaves the mark out by itself.
	const text = new TextDecoder(read.encoding).decode(bytes);
	return { text, format: { ...read, ...newlineOf(text) } };
}

let windows: Map<string, number> | undefined;

/** The bytes of a text, or nothing when its encoding lacks one of its characters. */
export function encodeText(
	text: string,
	{ encoding, mark }: TextFormat,
): Uint8Array<ArrayBuffer> | undefined {
	const start = mark
		? (marks.find(([name]) => name === encoding)?.[1] ?? [])
		: [];
	if (encoding === "utf-8") {
		const body = new TextEncoder().encode(text);
		const bytes = new Uint8Array(start.length + body.length);
		bytes.set(start);
		bytes.set(body, start.length);
		return bytes;
	}
	if (encoding === "windows-1252") {
		windows ??= new Map(
			[
				...new TextDecoder(encoding).decode(
					Uint8Array.from({ length: 256 }, (_, byte) => byte),
				),
			].map((letter, byte) => [letter, byte]),
		);
		const bytes = new Uint8Array(text.length);
		for (let index = 0; index < text.length; index++) {
			const byte = windows.get(text[index] as string);
			if (byte === undefined) return undefined;
			bytes[index] = byte;
		}
		return bytes;
	}
	const bytes = new Uint8Array(start.length + text.length * 2);
	bytes.set(start);
	const view = new DataView(bytes.buffer, start.length);
	for (let index = 0; index < text.length; index++)
		view.setUint16(index * 2, text.charCodeAt(index), encoding === "utf-16le");
	return bytes;
}

/** Rows of a hexadecimal view: where each one starts, its bytes, and the letters among them. */
export function hexRows(bytes: Uint8Array, width: number) {
	const rows: { offset: string; hex: string; text: string }[] = [];
	for (let start = 0; start < bytes.length; start += width) {
		const part = [...bytes.subarray(start, start + width)];
		rows.push({
			offset: start.toString(16).padStart(6, "0"),
			hex: part.map((byte) => byte.toString(16).padStart(2, "0")).join(" "),
			text: part
				.map((byte) =>
					byte > 31 && byte < 127 ? String.fromCharCode(byte) : "·",
				)
				.join(""),
		});
	}
	return rows;
}
