// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { BusyLabel, Spinner } from "../../src/layout/spinner.tsx";

afterEach(cleanup);

test("announces itself unless decorative", () => {
	const { rerender } = render(<Spinner />);
	expect(screen.getByRole("progressbar", { name: "Loading" })).toBeTruthy();
	rerender(<Spinner decorative />);
	expect(screen.queryByRole("progressbar")).toBeNull();
});

test("keeps the button label and name while busy", () => {
	render(
		<button type="button">
			<BusyLabel busy>Save</BusyLabel>
		</button>,
	);
	expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
	expect(screen.queryByRole("progressbar")).toBeNull();
});
