// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { ImagePicker, remoteOptions } from "../../src/create/image-picker.tsx";
import type { RemoteImage } from "../../src/create/remote-images.ts";

afterEach(cleanup);

const image = (
	os: string,
	release: string,
	variant: string,
	number?: string,
): RemoteImage => {
	const name = os.toLowerCase();
	return {
		alias: `${name}/${release}/${variant}`,
		aliases: [
			`${name}/${release}/${variant}`,
			...(number ? [`${name}/${number}/${variant}`] : []),
		],
		os,
		release,
		variant,
		types: ["container"],
	};
};

const options = remoteOptions(
	[
		image("Zeta", "1", "default"),
		image("Alpine", "3.9", "default"),
		image("Alpine", "3.25", "default"),
		image("Alpine", "edge", "default"),
		image("Debian", "bookworm", "cloud", "12"),
		image("Debian", "bookworm", "default", "12"),
		image("Debian", "trixie", "cloud", "13"),
		image("Debian", "trixie", "default", "13"),
	],
	"container",
);

function Picker() {
	const [value, setValue] = useState("");
	return (
		<>
			<ImagePicker options={options} remote value={value} onChange={setValue} />
			<output aria-label="Chosen">{value}</output>
		</>
	);
}

const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent);
const releases = () =>
	[...document.querySelectorAll('input[name="image"]')].map(
		(input) => input.closest("label")?.textContent,
	);
const chosen = () => screen.getByLabelText("Chosen").textContent;

test("sorts public images by distribution, release and variant", () => {
	render(<Picker />);
	expect(tabs()).toEqual(["Debian", "Alpine", "Zeta"]);
	expect(releases()).toEqual(["13Trixie", "12Bookworm"]);
	expect(screen.queryByRole("radio", { name: "Cloud" })).toBeNull();

	fireEvent.click(screen.getByRole("radio", { name: /13/ }));
	expect(chosen()).toBe("debian/trixie/default");
	fireEvent.click(screen.getByRole("radio", { name: "Cloud" }));
	expect(chosen()).toBe("debian/trixie/cloud");
	fireEvent.click(screen.getByRole("radio", { name: /12/ }));
	expect(chosen()).toBe("debian/bookworm/cloud");

	fireEvent.click(screen.getByRole("tab", { name: "Alpine" }));
	expect(releases()).toEqual(["3.25", "3.9", "Edge"]);
	expect(chosen()).toBe("debian/bookworm/cloud");
});

test("a search leaves the tabs and releases that match", () => {
	render(<Picker />);
	const search = screen.getByLabelText("Search images");
	fireEvent.change(search, { target: { value: "debian/12" } });
	expect(tabs()).toEqual(["Debian"]);
	expect(releases()).toEqual(["12Bookworm"]);
	fireEvent.change(search, { target: { value: "edge" } });
	expect(tabs()).toEqual(["Alpine"]);
	fireEvent.click(screen.getByRole("radio", { name: "Edge" }));
	fireEvent.change(search, { target: { value: "" } });
	expect(
		screen.getByRole("tab", { name: "Alpine" }).getAttribute("aria-selected"),
	).toBe("true");
	expect(chosen()).toBe("alpine/edge/default");
	fireEvent.change(search, { target: { value: "nothing" } });
	expect(screen.queryAllByRole("tab")).toHaveLength(0);
	expect(screen.getByText("No match")).toBeTruthy();
});
