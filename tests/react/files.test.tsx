// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { decodeText, encodeText } from "../../src/files/content.ts";
import { Files } from "../../src/files/files.tsx";
import { ReadOnly } from "../../src/layout/read-only.tsx";
import { FakeUpload } from "./support/xhr.ts";

vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<object>()),
	useBlocker: () => ({ status: "idle" }),
}));

interface Kept {
	bytes: Uint8Array;
	modified: string;
}

const opened = "2027-01-01 10:00:00 +0000 UTC";
let kept: Record<string, Kept>;
let asked: { path: string; method: string; range?: string }[];
let turn = 0;

const bytes = (text: string) => new TextEncoder().encode(text);

beforeEach(() => {
	kept = {};
	asked = [];
	FakeUpload.sent = [];
	vi.stubGlobal("XMLHttpRequest", FakeUpload);
	// jsdom lays nothing out, and the editor measures its text.
	Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
	Range.prototype.getBoundingClientRect = () => new DOMRect();
	window.matchMedia ??= (() => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	})) as never;
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			const path = new URL(url, "https://incus.test").searchParams.get(
				"path",
			) as string;
			const method = init.method ?? "GET";
			const range = new Headers(init.headers).get("range") ?? undefined;
			asked.push({ path, method, range });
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
			const headers: Record<string, string> = {
				"x-incus-type": "file",
				"x-incus-uid": "33",
				"x-incus-gid": "33",
				"x-incus-mode": "0640",
				"x-incus-modified": file.modified,
				"content-length": String(file.bytes.length),
			};
			if (method === "HEAD") return new Response(null, { headers });
			const [, from, to] = range?.match(/bytes=(\d+)-(\d+)/) ?? [];
			if (!from || !to) return new Response(file.bytes.slice(), { headers });
			if (Number(from) >= file.bytes.length)
				return new Response(null, { status: 416 });
			const part = file.bytes.slice(Number(from), Number(to) + 1);
			headers["content-range"] =
				`bytes ${from}-${Number(from) + part.length - 1}/${file.bytes.length}`;
			return new Response(part, { status: 206, headers });
		}),
	);
});

function show(name: string, content: string | Uint8Array, readOnly = false) {
	kept[`/${name}`] = {
		bytes: typeof content === "string" ? bytes(content) : content,
		modified: opened,
	};
	const onOpen = vi.fn();
	const key = `test-${++turn}`;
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

async function type(name: string, text: string) {
	const box = await screen.findByLabelText(`Content of ${name}`, undefined, {
		timeout: 5000,
	});
	const editor = EditorView.findFromDOM(box) as EditorView;
	act(() => editor.dispatch({ changes: { from: 0, insert: text } }));
}

const save = () =>
	act(async () => {
		fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
	});

const sent = () =>
	new Promise<Uint8Array>((done) => {
		const reader = new FileReader();
		reader.onload = () => done(new Uint8Array(reader.result as ArrayBuffer));
		reader.readAsArrayBuffer(FakeUpload.sent[0]?.body as Blob);
	});

test.each([
	["UTF-8", bytes("été\n")],
	["UTF-8 with a mark", new Uint8Array([0xef, 0xbb, 0xbf, 0x61])],
	["UTF-16", new Uint8Array([0xff, 0xfe, 0xe9, 0, 0x0a, 0])],
	["UTF-16 BE", new Uint8Array([0xfe, 0xff, 0, 0xe9])],
	["Windows-1252", Uint8Array.from([0x63, 0x61, 0x66, 0xe9, 0x80])],
])("a text in %s goes back as it came", (_, source) => {
	const read = decodeText(source);
	const back = read && encodeText(read.text, read.format);
	expect([...(back ?? [])]).toEqual([...source]);
});

test("bytes that are no text are not read as one", () => {
	expect(decodeText(Uint8Array.from([0x61, 0, 0x62]))).toBeUndefined();
	expect(decodeText(Uint8Array.from([0xe9, 0x01, 0x62]))).toBeUndefined();
});

test.each([
	"a\r\nb\r\n",
	"a\r\nb\nc\rd\n",
])("saving %j keeps its line ends, its owner and its mode", async (text) => {
	show("notes.txt", text);
	await type("notes.txt", "X");
	await save();
	expect(FakeUpload.sent).toHaveLength(1);
	expect([...(await sent())]).toEqual([...bytes(`X${text}`)]);
	expect(FakeUpload.sent[0]?.headers).toMatchObject({
		"X-Incus-uid": "33",
		"X-Incus-gid": "33",
		"X-Incus-mode": "0640",
		"X-Incus-write": "overwrite",
	});
});

test("a file that changed on the server is only overwritten on demand", async () => {
	show("notes.txt", "one");
	await type("notes.txt", "X");
	kept["/notes.txt"] = {
		bytes: bytes("two"),
		modified: "2027-01-01 10:05:00 +0000 UTC",
	};
	await save();
	expect(FakeUpload.sent).toHaveLength(0);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Overwrite" }));
	});
	expect(FakeUpload.sent).toHaveLength(1);
});

test("without the right to write a text is only read", async () => {
	show("notes.txt", "one", true);
	const box = await screen.findByLabelText("Content of notes.txt");
	expect(box.getAttribute("contenteditable")).toBe("false");
	expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
});

test("a long text is read in parts, never whole", async () => {
	show("big.log", "line\n".repeat(1_200_000));
	await screen.findByLabelText("Content of big.log", undefined, {
		timeout: 5000,
	});
	const reads = asked.filter(
		({ path, method }) => path === "/big.log" && method === "GET",
	);
	expect(reads.map(({ range }) => range)).toEqual([
		"bytes=0-262143",
		"bytes=0-1048575",
	]);
	expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
});

const trap = `<script>window.trapped = 1</script>
<img src="https://evil.test/a.png" onerror="window.trapped = 2">`;

test("a trapped page is shown as its text", async () => {
	const { container } = show("page.html", trap);
	const box = await screen.findByLabelText("Content of page.html");
	expect(box.textContent).toContain("window.trapped = 1");
	expect(container.querySelector("script, iframe, object, img")).toBeNull();
});

test("a trapped Markdown keeps its words and loses what could run or load", async () => {
	const { container, onOpen } = show(
		"readme.md",
		`# Title

${trap}

[run](javascript:window.trapped=3) [data](data:text/html,x) [web](https://example.org) [next](docs/b.md)

![far](https://evil.test/b.png) <b onclick="window.trapped = 4">bold</b>
`,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
	const page = await screen.findByRole("article", { name: "Preview" });
	expect(page.querySelector("h1")?.textContent?.trim()).toBe("Title");
	expect(page.textContent).toContain("bold");
	expect(page.textContent).not.toContain("trapped");
	expect(
		page.querySelector("script, img, iframe, style, [onclick]"),
	).toBeNull();
	expect(
		[...page.querySelectorAll("a")].map((link) => link.getAttribute("href")),
	).toEqual(["https://example.org"]);
	fireEvent.click(screen.getByRole("button", { name: "next" }));
	expect(onOpen).toHaveBeenCalledWith({ file: "/docs/b.md" });
	expect(container.querySelector("script")).toBeNull();
	expect("trapped" in window).toBe(false);
});
