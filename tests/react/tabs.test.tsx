// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Tabs } from "../../src/resources/editing/parts.tsx";

afterEach(cleanup);

test("tabs follow the keyboard pattern and bind the panel", () => {
	render(
		<Tabs
			tabs={[
				{ label: "Configuration", content: <p>config</p> },
				{ label: "State", content: <p>state</p> },
				{ label: "Access", content: <p>access</p> },
			]}
		/>,
	);
	const first = screen.getByRole("tab", { name: "Configuration" });
	const second = screen.getByRole("tab", { name: "State" });
	const third = screen.getByRole("tab", { name: "Access" });
	expect(first.tabIndex).toBe(0);
	expect(second.tabIndex).toBe(-1);
	const panel = screen.getByRole("tabpanel");
	expect(panel.getAttribute("aria-labelledby")).toBe(first.id);
	expect(first.getAttribute("aria-controls")).toBe(panel.id);

	first.focus();
	fireEvent.keyDown(first, { key: "ArrowRight" });
	expect(second.getAttribute("aria-selected")).toBe("true");
	expect(second.tabIndex).toBe(0);
	expect(document.activeElement).toBe(second);
	expect(panel.getAttribute("aria-labelledby")).toBe(second.id);
	expect(panel.textContent).toBe("state");

	fireEvent.keyDown(second, { key: "End" });
	expect(third.getAttribute("aria-selected")).toBe("true");
	expect(document.activeElement).toBe(third);

	fireEvent.keyDown(third, { key: "ArrowRight" });
	expect(first.getAttribute("aria-selected")).toBe("true");
	fireEvent.keyDown(first, { key: "ArrowLeft" });
	expect(third.getAttribute("aria-selected")).toBe("true");
	fireEvent.keyDown(third, { key: "Home" });
	expect(first.getAttribute("aria-selected")).toBe("true");
});
