// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { Files } from "../../src/files/files.tsx";
import { copyName, dragArea } from "../../src/files/picture.ts";
import { isDrawing, shapeOf, writtenAs } from "../../src/files/shapes.ts";
import { ReadOnly } from "../../src/layout/read-only.tsx";
import { FakeUpload } from "./support/xhr.ts";

vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<object>()),
	useBlocker: () => ({ status: "idle" }),
}));

const latin = (text: string) =>
	Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const chunk = (name: string, body = "") =>
	`\0\0\0${String.fromCharCode(body.length)}${name}${body}crc.`;
const png = (depth = 8, ...more: string[]) =>
	latin(
		`\x89PNG\r\n\x1a\n${chunk("IHDR", `\0\0\0\x04\0\0\0\x02${String.fromCharCode(depth)}\x06\0\0\0`)}${more.join("")}${chunk("IDAT")}`,
	);

let kept: Record<string, { bytes: Uint8Array; modified: string }>;
let made: Blob[];
let turn = 0;

beforeEach(() => {
	kept = {};
	made = [];
	FakeUpload.sent = [];
	vi.stubGlobal("XMLHttpRequest", FakeUpload);
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			disconnect() {}
		},
	);
	Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
	Range.prototype.getBoundingClientRect = () => new DOMRect();
	window.matchMedia ??= (() => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	})) as never;
	URL.createObjectURL = (blob) => `blob:${made.push(blob as Blob)}`;
	URL.revokeObjectURL = () => {};
	// jsdom neither decodes nor draws: the sizes are those of the header above.
	Object.defineProperties(HTMLImageElement.prototype, {
		naturalWidth: { configurable: true, value: 4 },
		naturalHeight: { configurable: true, value: 2 },
	});
	HTMLCanvasElement.prototype.getContext = (() => ({
		drawImage() {},
		translate() {},
		rotate() {},
		scale() {},
	})) as never;
	HTMLCanvasElement.prototype.toBlob = function (done, type) {
		done(new Blob([`${this.width}x${this.height}`], { type }));
	};
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			const path = new URL(url, "https://incus.test").searchParams.get(
				"path",
			) as string;
			if (path === "/")
				return Response.json({
					type: "sync",
					metadata: Object.keys(kept).map((name) => name.slice(1)),
				});
			const file = kept[path];
			if (!file)
				return Response.json(
					{ type: "error", error: "file does not exist" },
					{ status: 404 },
				);
			return new Response(init.method === "HEAD" ? null : file.bytes.slice(), {
				headers: {
					// What the server says of the content is never believed.
					"content-type": "text/html",
					"x-incus-type": "file",
					"x-incus-uid": "33",
					"x-incus-gid": "33",
					"x-incus-mode": "0640",
					"x-incus-modified": file.modified,
					"content-length": String(file.bytes.length),
				},
			});
		}),
	);
});

function show(name: string, bytes: Uint8Array, readOnly = false) {
	kept[`/${name}`] = { bytes, modified: "2027-01-01 10:00:00 +0000 UTC" };
	const onOpen = vi.fn();
	const key = `picture-${++turn}`;
	const view = render(
		<ReadOnly when={readOnly}>
			<Files
				source={{
					key,
					url: (path) => `/files?path=${encodeURIComponent(path)}`,
				}}
				place={{ file: `/${name}` }}
				onOpen={onOpen}
			/>
		</ReadOnly>,
	);
	return { ...view, onOpen };
}

async function loaded(name: string) {
	const picture = await screen.findByAltText(name, undefined, {
		timeout: 5000,
	});
	fireEvent.load(picture);
	return picture;
}

const press = (name: string | RegExp) =>
	act(async () => {
		fireEvent.click(screen.getByRole("button", { name }));
	});

const textOf = (blob: Blob) =>
	new Promise((done) => {
		const reader = new FileReader();
		reader.onload = () => done(reader.result);
		reader.readAsText(blob);
	});

test.each([
	["a.png", png(), "image/png"],
	["a", latin("\xff\xd8\xff\xe0"), "image/jpeg"],
	["a.png", latin("GIF89a"), "image/gif"],
	["a", latin("RIFF\0\0\0\0WEBPVP8 "), "image/webp"],
	["a", latin("\0\0\0\x20ftypavif"), "image/avif"],
	["a", latin("\0\0\x01\0\x01\0"), "image/x-icon"],
])("%s is told from its bytes", (name, bytes, type) => {
	expect(shapeOf(bytes, name)).toEqual({ kind: "image", type });
});

test("sounds, films and documents are told from their bytes", () => {
	expect(shapeOf(latin("%PDF-1.7"), "a")).toEqual({ kind: "pdf" });
	expect(shapeOf(latin("\0\0\0\x20ftypisom"), "a")).toEqual({
		kind: "media",
		media: "video",
	});
	expect(shapeOf(latin("ID3\x04"), "a")).toEqual({
		kind: "media",
		media: "audio",
	});
	expect(shapeOf(latin("<script>"), "a.png")).toBeUndefined();
	expect(shapeOf(latin("\xff\xfea\0"), "notes.txt")).toBeUndefined();
});

test("only what a canvas writes without loss can be changed", () => {
	expect(writtenAs(png(), "image/png")).toEqual({ type: "image/png" });
	expect(writtenAs(png(16), "image/png")).toBeUndefined();
	expect(writtenAs(png(8, chunk("acTL")), "image/png")).toBeUndefined();
	expect(writtenAs(latin("GIF89a"), "image/gif")).toBeUndefined();
	expect(
		writtenAs(
			latin("RIFF\0\0\0\0WEBPVP8X\x02\0\0\0\0\0ANIM\0\0\0\0"),
			"image/webp",
		),
	).toBeUndefined();
});

test("a drawing is found behind what may come before it", () => {
	expect(isDrawing('<?xml version="1.0"?>\n<!-- a > b -->\n<svg>')).toBe(true);
	expect(isDrawing("<html><svg>")).toBe(false);
	expect(isDrawing(`${"<!---->".repeat(1000)}x`)).toBe(false);
});

test("an area stays inside its picture", () => {
	const size = { width: 100, height: 50 };
	const area = { x: 10, y: 10, width: 20, height: 20 };
	expect(dragArea(area, "", 500, -500, size)).toEqual({ ...area, x: 80, y: 0 });
	expect(dragArea(area, "se", 500, 500, size)).toEqual({
		x: 10,
		y: 10,
		width: 90,
		height: 40,
	});
	expect(dragArea(area, "nw", 500, 500, size)).toEqual({
		x: 29,
		y: 29,
		width: 1,
		height: 1,
	});
});

test("a copy takes the next free name", () => {
	expect(copyName("a.png", ["a.png", "a-2.png"])).toBe("a-3.png");
	expect(copyName(".hidden", [])).toBe(".hidden-2");
});

test("a picture is turned, and replaced only once that is confirmed", async () => {
	show("a.png", png());
	await loaded("a.png");
	expect(made[0]?.type).toBe("image/png");
	await press("Turn right");
	expect(screen.getByText(/2 × 4/)).toBeTruthy();
	await press(/^Save(?! a copy)/);
	expect(FakeUpload.sent).toHaveLength(0);
	await press("Replace");
	expect(FakeUpload.sent).toHaveLength(1);
	expect(await textOf(FakeUpload.sent[0]?.body as Blob)).toBe("2x4");
	expect(FakeUpload.sent[0]?.headers).toMatchObject({
		"X-Incus-uid": "33",
		"X-Incus-gid": "33",
		"X-Incus-mode": "0640",
	});
});

test("undo goes back to the picture as it was", async () => {
	show("a.png", png());
	await loaded("a.png");
	await press("Turn left");
	await press("Undo");
	expect(screen.getByText(/4 × 2/)).toBeTruthy();
	expect(
		(screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement)
			.disabled,
	).toBe(true);
});

test("a copy is written beside the original, and opened", async () => {
	const { onOpen } = show("a.png", png());
	await loaded("a.png");
	await press("Flip left to right");
	await press("Save a copy");
	await act(async () => {
		fireEvent.click(
			screen
				.getAllByRole("button", { name: "Save" })
				.at(-1) as HTMLButtonElement,
		);
	});
	expect(FakeUpload.sent).toHaveLength(1);
	await act(async () => FakeUpload.sent[0]?.answer(200, { type: "sync" }));
	expect(String(FakeUpload.sent[0]?.url)).toContain("a-2.png");
	expect(onOpen).toHaveBeenCalledWith({ file: "/a-2.png" });
});

test.each([
	["a moving picture", "a.gif", latin("GIF89a"), false],
	["a picture without the right to write", "a.png", png(), true],
])("%s is only shown", async (_, name, bytes, readOnly) => {
	show(name, bytes, readOnly);
	await loaded(name);
	expect(screen.queryByRole("button", { name: "Crop" })).toBeNull();
	expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
});

test("a picture the browser cannot read is shown by its bytes", async () => {
	show("a.png", png());
	fireEvent.error(await screen.findByAltText("a.png"));
	expect(screen.getByRole("table", { name: "Hexadecimal view" })).toBeTruthy();
});

test("a trapped drawing is a picture, never a part of the page", async () => {
	const { container } = show(
		"a.svg",
		latin(
			`<svg xmlns="http://www.w3.org/2000/svg" onload="window.trapped=1"><script>window.trapped=2</script><image href="https://evil.test/a.png"/></svg>`,
		),
	);
	await loaded("a.svg");
	expect(made[0]?.type).toBe("image/svg+xml");
	expect(
		container.querySelector(
			"script, iframe, object, embed, image, [onload], .stage svg",
		),
	).toBeNull();
	expect("trapped" in window).toBe(false);
});
