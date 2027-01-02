// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { dismiss, notify } from "../../src/layout/toast.ts";
import { freeSpan } from "../../src/layout/toast-room.ts";
import { arrange, Toaster } from "../../src/layout/toaster.tsx";

afterEach(() => {
	act(() => dismiss(undefined as never));
	cleanup();
	vi.unstubAllGlobals();
});

const screen = { top: 8, bottom: 840 };

test("the toasts go to the lowest free place that holds them", () => {
	expect(freeSpan(screen, [], 100)).toEqual(screen);
	// Terminal keys at the bottom: just above them.
	expect(freeSpan(screen, [{ top: 780, bottom: 824 }], 100)).toEqual({
		top: 8,
		bottom: 772,
	});
	// The buttons of a dialog half way up leave room under them.
	expect(freeSpan(screen, [{ top: 500, bottom: 544 }], 100)).toEqual({
		top: 552,
		bottom: 840,
	});
	// A field above the keys, and no room between the two.
	const typing = [
		{ top: 780, bottom: 824 },
		{ top: 700, bottom: 720 },
	];
	expect(freeSpan(screen, typing, 100)).toEqual({ top: 8, bottom: 692 });
});

test("with no place large enough, the tallest one is taken", () => {
	expect(
		freeSpan({ top: 8, bottom: 300 }, [{ top: 100, bottom: 140 }], 400),
	).toEqual({ top: 148, bottom: 300 });
});

const item = (id: string, height: number, type = "error") =>
	({ id, type, height }) as Parameters<typeof arrange>[0][number];

test("news that do not fit wait, and the first one always shows", () => {
	const items = [item("a", 300), item("b", 100), item("c", 60)];
	expect([...arrange(items).waiting]).toEqual([]);
	expect([...arrange(items, 420).waiting]).toEqual(["c"]);
	expect([...arrange(items, 200).waiting]).toEqual(["b", "c"]);
	expect(arrange(items).need).toBe(300);
	expect(arrange([item("w", 80, "loading"), ...items]).need).toBe(388);
});

test("a phone stacks the toasts at the bottom and swipes them down", () => {
	vi.stubGlobal(
		"matchMedia",
		vi.fn(() => ({
			matches: true,
			addEventListener: () => {},
			removeEventListener: () => {},
		})),
	);
	render(<Toaster />);
	act(() => {
		notify("error", { title: "Failed" });
	});
	const stack = document.querySelector<HTMLElement>(".toasts");
	expect(stack?.dataset.edge).toBe("bottom");
	expect(stack?.dataset.measured).toBe("true");
});
