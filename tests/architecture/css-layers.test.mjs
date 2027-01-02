// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";

// A build links each stylesheet in its own chunk order, and the first one to
// name a layer places it. index.html has to name them all before any of them.
test("index.html fixes the order of every CSS layer", async () => {
	const html = await readFile("index.html", "utf8");
	const order = html
		.match(/<head>[\s\S]*?<style>\s*@layer ([^;{]+);[\s\S]*?<\/head>/)?.[1]
		.split(",")
		.map((name) => name.trim());
	assert.deepEqual(order, [
		"properties",
		"theme",
		"base",
		"vem",
		"components",
		"utilities",
		"incus-components",
	]);
	const files = ["node_modules/@hyecompany/vem-ui/dist/styles.css"];
	for (const root of ["src", "shared/components/src"])
		for (const file of await readdir(root, { recursive: true }))
			if (file.endsWith(".css")) files.push(resolve(root, file));
	for (const file of files) {
		const css = (await readFile(file, "utf8")).replace(/\/\*[\s\S]*?\*\//g, "");
		for (const [, names] of css.matchAll(/@layer\s+([\w\s,.-]+?)\s*[;{]/g)) {
			const places = names.split(",").map((name) => order.indexOf(name.trim()));
			assert.ok(
				places.every((place, i) => place > (places[i - 1] ?? -1)),
				`${file}: "@layer ${names}" does not follow the order of index.html`,
			);
		}
	}
});
