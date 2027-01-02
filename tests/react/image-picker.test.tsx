// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ImagePicker, remoteOptions } from "../../src/create/image-picker.tsx";
import type { RemoteImage } from "../../src/create/remote-images.ts";

beforeEach(() => {
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
});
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
		image("Debian", "forky", "default", "14"),
	],
	"container",
);

const local = [
	{ id: "abc123", name: "golden-web", note: "130 MiB", os: "Debian" },
];

function Picker() {
	const [value, setValue] = useState("");
	return (
		<>
			<ImagePicker
				options={options}
				local={local}
				value={value}
				onChange={setValue}
			/>
			<output aria-label="Chosen">{value}</output>
		</>
	);
}

const names = (group: string) => {
	const gallery = screen.queryByRole("radiogroup", { name: group });
	return gallery
		? [...gallery.querySelectorAll('input[name="image"]')].map((card) =>
				card.getAttribute("aria-label"),
			)
		: [];
};
const releases = () =>
	[...document.querySelectorAll('input[name="image-release"]')].map(
		(input) => input.closest("label")?.textContent,
	);
const chosen = () => screen.getByLabelText("Chosen").textContent;
const click = (name: string | RegExp) =>
	fireEvent.click(screen.getByRole("radio", { name }));

test("one click on a distribution takes its current release as it comes", () => {
	render(<Picker />);
	expect(names("Public images")).toEqual([
		"Debian 13 Trixie",
		"Alpine 3.25",
		"Zeta 1",
	]);
	expect(releases()).toEqual([]);

	click("Alpine 3.25");
	expect(chosen()).toBe("alpine/3.25/default");
	expect(releases()).toEqual(["3.25", "3.9", "Edge"]);

	click("Debian 13 Trixie");
	expect(chosen()).toBe("debian/trixie/default");
	expect(releases()).toEqual(["14Forky", "13Trixie", "12Bookworm"]);
});

test("an open card changes the release and keeps the variant", () => {
	render(<Picker />);
	click("Debian 13 Trixie");
	click("Cloud");
	expect(chosen()).toBe("debian/trixie/cloud");
	click(/^12/);
	expect(chosen()).toBe("debian/bookworm/cloud");
});

test("a search finds a release and a variant from parts of their names", () => {
	render(<Picker />);
	const search = screen.getByLabelText("Search images");
	fireEvent.change(search, { target: { value: "deb 13 cloud" } });
	expect(names("Public images")).toEqual(["Debian 13 Trixie · Cloud"]);
	expect(names("Local images")).toEqual([]);
	fireEvent.keyDown(search, { key: "Enter" });
	expect(chosen()).toBe("debian/trixie/cloud");

	fireEvent.change(search, { target: { value: "nothing" } });
	expect(names("Public images")).toEqual([]);
	expect(screen.getByText("No match")).toBeTruthy();
	expect(chosen()).toBe("debian/trixie/cloud");
});

test("images of this server stand apart in the same gallery", () => {
	render(<Picker />);
	expect(names("Local images")).toEqual(["golden-web 130 MiB"]);
	click("golden-web 130 MiB");
	expect(chosen()).toBe("abc123");
	expect(releases()).toEqual([]);
});

test("an image server that does not answer can be asked again", () => {
	const retry = vi.fn();
	render(
		<ImagePicker
			options={undefined}
			error="Failed to fetch"
			onRetry={retry}
			value=""
			onChange={() => {}}
		/>,
	);
	expect(screen.getByRole("alert").textContent).toContain("Failed to fetch");
	fireEvent.click(screen.getByRole("button", { name: "Try again" }));
	expect(retry).toHaveBeenCalledOnce();
});
