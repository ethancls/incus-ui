// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SearchField } from "../../src/layout/data-table.tsx";
import { setPreference } from "../../src/layout/preferences.ts";
import {
	SaveKey,
	ShortcutHint,
	useSaveShortcut,
	useShortcut,
} from "../../src/layout/shortcut.tsx";

function Probe({ shortcut, action }: { shortcut: string; action(): void }) {
	useShortcut(shortcut, action);
	return <p>probe</p>;
}

afterEach(() => {
	cleanup();
	setPreference("shortcuts", undefined);
});

test("ignores a key already handled and keys under a modal window", () => {
	const action = vi.fn();
	render(<Probe shortcut="n" action={action} />);
	const handled = new KeyboardEvent("keydown", {
		key: "n",
		cancelable: true,
		bubbles: true,
	});
	handled.preventDefault();
	window.dispatchEvent(handled);
	expect(action).not.toHaveBeenCalled();

	const dialog = document.createElement("div");
	dialog.setAttribute("role", "dialog");
	dialog.setAttribute("aria-modal", "true");
	document.body.append(dialog);
	fireEvent.keyDown(window, { key: "n" });
	expect(action).not.toHaveBeenCalled();
	dialog.remove();
	fireEvent.keyDown(window, { key: "n" });
	expect(action).toHaveBeenCalledTimes(1);
});

test("single-key shortcuts can be turned off while mod shortcuts still work", () => {
	const single = vi.fn();
	const modified = vi.fn();
	render(
		<>
			<Probe shortcut="r" action={single} />
			<Probe shortcut="mod+k" action={modified} />
		</>,
	);
	setPreference("shortcuts", "off");
	fireEvent.keyDown(window, { key: "r" });
	fireEvent.keyDown(window, { key: "k", ctrlKey: true });
	expect(single).not.toHaveBeenCalled();
	expect(modified).toHaveBeenCalledTimes(1);
	expect(screen.getAllByText("probe")).toHaveLength(2);
});

test("a slash goes to the search field of the page", () => {
	render(<SearchField label="Search things" value="" onChange={() => {}} />);
	const field = screen.getByRole("searchbox", { name: "Search things" });
	fireEvent.keyDown(window, { key: "/" });
	expect(document.activeElement).toBe(field);
	expect(screen.getByText("/")).toBeTruthy();
});

test("a save shortcut runs the action unless a window is open over it", () => {
	const action = vi.fn();
	function Probe() {
		useSaveShortcut(action, true);
		return null;
	}
	render(<Probe />);
	fireEvent.keyDown(window, { key: "s", ctrlKey: true });
	expect(action).toHaveBeenCalledTimes(1);
	const dialog = document.createElement("div");
	dialog.setAttribute("role", "dialog");
	dialog.setAttribute("aria-modal", "true");
	document.body.append(dialog);
	fireEvent.keyDown(window, { key: "s", ctrlKey: true });
	expect(action).toHaveBeenCalledTimes(1);
	dialog.remove();
});

test("the save button shows its key, and a tooltip drops keys that are off", () => {
	render(
		<>
			<SaveKey />
			<ShortcutHint label="Refresh" shortcut="r" />
			<ShortcutHint label="Search" shortcut="mod+k" />
		</>,
	);
	expect(screen.getByText("Ctrl S")).toBeTruthy();
	expect(screen.getByText("R")).toBeTruthy();
	expect(screen.getByText("Ctrl K")).toBeTruthy();
	setPreference("shortcuts", "off");
	cleanup();
	render(
		<>
			<ShortcutHint label="Refresh" shortcut="r" />
			<ShortcutHint label="Search" shortcut="mod+k" />
		</>,
	);
	expect(screen.queryByText("R")).toBeNull();
	expect(screen.getByText("Ctrl K")).toBeTruthy();
});
