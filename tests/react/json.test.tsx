// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Json, JsonInput } from "../../src/layout/json.tsx";

afterEach(cleanup);

const words = (root: Element, kind: string) =>
	[...root.querySelectorAll(`[data-json="${kind}"]`)].map(
		(node) => node.textContent,
	);

test("tells keys, values and brackets apart without changing the text", () => {
	const value = {
		name: 'say "hi": {1}',
		count: -1.5e3,
		on: true,
		none: null,
		list: ["a"],
	};
	const { container } = render(<Json value={value} />);
	const lines = [...container.querySelectorAll("pre > span")].map(
		(line) => line.textContent,
	);
	expect(lines.join("\n")).toBe(JSON.stringify(value, null, 2));
	expect(words(container, "key")).toEqual([
		'"name"',
		'"count"',
		'"on"',
		'"none"',
		'"list"',
	]);
	expect(words(container, "string")).toEqual(['"say \\"hi\\": {1}"', '"a"']);
	expect(words(container, "number")).toEqual(["-1500"]);
	expect(words(container, "literal")).toEqual(["true", "null"]);
	expect(words(container, "bracket")).toEqual(["{", "[", "]", "}"]);
});

test("colours a field as it is typed and keeps its value in the form", () => {
	const { container } = render(
		<form>
			<JsonInput name="value" aria-label="Value" defaultValue="{}" />
		</form>,
	);
	fireEvent.change(screen.getByLabelText("Value"), {
		target: { value: '{"a": 1' },
	});
	expect(container.querySelector("pre")?.textContent).toBe('{"a": 1\n');
	expect(words(container, "key")).toEqual(['"a"']);
	const form = container.querySelector("form") as HTMLFormElement;
	expect(new FormData(form).get("value")).toBe('{"a": 1');
});
