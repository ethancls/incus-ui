// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { VolumeFiles } from "../../src/resources/volume-files.tsx";
import { FakeUpload } from "./support/xhr.ts";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

async function drop(name: string) {
	FakeUpload.sent = [];
	vi.stubGlobal("XMLHttpRequest", FakeUpload);
	vi.stubGlobal(
		"fetch",
		vi.fn(async (_url: string, init: RequestInit = {}) => {
			if (init.method === "HEAD")
				return new Response(null, { headers: { "x-incus-type": "file" } });
			return Response.json({
				type: "sync",
				status_code: 200,
				metadata: ["notes.txt"],
			});
		}),
	);
	render(<VolumeFiles base="/files?project=default" />);
	await screen.findByText("notes.txt");
	await act(async () => {
		fireEvent.change(screen.getByLabelText("Files to upload"), {
			target: { files: [new File(["new"], name)] },
		});
	});
	return FakeUpload.sent;
}

test("a volume asks before a file replaces one of the same name", async () => {
	const writes = await drop("notes.txt");
	expect(writes).toHaveLength(0);
	expect(screen.getByRole("dialog").textContent).toContain(
		"Replace existing files?",
	);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Replace" }));
	});
	expect(writes).toHaveLength(1);
});

test("a volume takes a new file at once", async () => {
	expect(await drop("other.txt")).toHaveLength(1);
	expect(screen.queryByRole("dialog")).toBeNull();
});
