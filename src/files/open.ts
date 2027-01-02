// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { decodeText, encodingOf, type TextFormat } from "./content.ts";
import { shapeOf, writtenAs } from "./shapes.ts";
import {
	type FileSource,
	follow,
	nameOf,
	readBytes,
	type Stat,
} from "./source.ts";

const KIB = 1024;
const MIB = 1024 * KIB;

/** A longer text is read in parts, and only read. */
export const EDIT_LIMIT = 5 * MIB;
/** What is read of a long text at once. */
export const PART = MIB;
/** A longer picture or document is only downloaded, as it would be held whole. */
const SHOW_LIMIT = 64 * MIB;
/** Enough to tell what a file is, and the whole of most of them. */
const START = 256 * KIB;

export type Opened = { stat: Stat } & (
	| { kind: "directory" }
	| { kind: "text"; text: string; format: TextFormat }
	| { kind: "long"; format: Pick<TextFormat, "encoding" | "mark"> }
	| { kind: "binary"; start: Uint8Array }
	| {
			kind: "image";
			start: Uint8Array;
			blob: Blob;
			/** How it is written again once it is changed, when nothing is lost by it. */
			as?: { type: string; quality?: number };
	  }
	| { kind: "pdf"; start: Uint8Array; blob: Blob }
	| { kind: "media"; start: Uint8Array; media: "audio" | "video" }
);

export type OpenedAs<Kind extends Opened["kind"]> = Extract<
	Opened,
	{ kind: Kind }
>;

/** Reads a file as far as it takes to show it. Its bytes say what it is, not its name. */
export async function openFile(
	source: FileSource,
	path: string,
	signal: AbortSignal,
): Promise<Opened> {
	const found = await follow(source, path, signal);
	if (found.type === "directory") return { kind: "directory", stat: found };
	const start = await readBytes(source, found.path, 0, START, signal);
	const { size } = start.stat;
	const whole = (limit: number) =>
		size <= start.bytes.length
			? start
			: readBytes(source, found.path, 0, limit, signal);
	const shape = shapeOf(start.bytes, nameOf(found.path));
	if (shape?.kind === "media")
		return { ...shape, stat: start.stat, start: start.bytes };
	if (shape && size <= SHOW_LIMIT) {
		const { bytes, stat } = await whole(SHOW_LIMIT);
		const shown = { stat, start: start.bytes };
		// The type is ours: nothing in the file can make a page of it.
		if (shape.kind === "pdf")
			return {
				kind: "pdf",
				...shown,
				blob: new Blob([bytes], { type: "application/pdf" }),
			};
		return {
			kind: "image",
			...shown,
			blob: new Blob([bytes], { type: shape.type }),
			as: writtenAs(bytes, shape.type),
		};
	}
	const format = encodingOf(start.bytes, size <= start.bytes.length);
	if (format) {
		if (size > EDIT_LIMIT) return { kind: "long", stat: start.stat, format };
		const all = await whole(EDIT_LIMIT);
		const read = decodeText(all.bytes);
		if (read) return { kind: "text", stat: all.stat, ...read };
	}
	return { kind: "binary", stat: start.stat, start: start.bytes };
}
