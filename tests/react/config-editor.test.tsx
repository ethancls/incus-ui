// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ConfigEditor } from "../../src/resources/editing/parts.tsx";

afterEach(cleanup);

test("a key set on another page is shown with its link and left as it is", () => {
	const onChange = vi.fn();
	const value = {
		"core.https_address": ":8443",
		"oidc.issuer": "https://id.example",
		"oidc.token": "hidden-value",
	};
	render(
		<ConfigEditor
			value={value}
			hidden={() => false}
			variant="cards"
			filterable
			elsewhere={(key) =>
				key.startsWith("oidc.") ? <a href="#access">Access</a> : undefined
			}
			onChange={onChange}
		/>,
	);
	expect(screen.getByText("oidc.issuer")).toBeTruthy();
	expect(screen.getByText("https://id.example")).toBeTruthy();
	expect(screen.queryByText("hidden-value")).toBeNull();
	expect(screen.getAllByRole("link", { name: "Access" })).toHaveLength(2);
	expect(screen.queryByLabelText("Value of oidc.issuer")).toBeNull();

	fireEvent.change(screen.getByLabelText("Value of core.https_address"), {
		target: { value: ":9443" },
	});
	expect(onChange).toHaveBeenLastCalledWith({
		...value,
		"core.https_address": ":9443",
	});

	fireEvent.change(screen.getByLabelText("Filter keys"), {
		target: { value: "issuer" },
	});
	expect(screen.getAllByRole("link", { name: "Access" })).toHaveLength(1);
});
