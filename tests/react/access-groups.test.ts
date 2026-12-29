// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import {
	accessOf,
	type GroupAccess,
	memberGroup,
	projectViewerGroup,
	readScriptlet,
	writeScriptlet,
} from "../../src/access/groups.ts";
import {
	disableChange,
	enableChange,
	isOpenToAll,
	sharesScriptlet,
} from "../../src/access/sign-in.ts";

const standard: GroupAccess = { claim: "groups", standard: true, rules: [] };
const own: GroupAccess = {
	claim: "roles",
	standard: false,
	rules: [
		{ group: "Admins", role: "admin" },
		{ group: "Devs", role: "member", project: "web" },
		{ group: "Devs", role: "viewer", project: "db" },
	],
};

test("group and project names cannot leave their string in the scriptlet", () => {
	const plain = writeScriptlet({
		...own,
		rules: [{ group: "g", role: "member", project: "p" }],
	});
	const hostile = writeScriptlet({
		...own,
		rules: [
			{
				group: 'x"], "y": ["incus" # \\" é😀',
				role: "member",
				project: '"}\\',
			},
		],
	});
	expect(hostile).toContain(
		String.raw`"\"}\\": ["x\"], \"y\": [\"incus\" # \\\" \u00e9\U0001f600"]`,
	);
	expect(hostile).toMatch(/^[\x20-\x7e\n]+$/);
	expect(hostile.split("\n")).toHaveLength(plain.split("\n").length);
	for (const group of ["", " a", "a\nb", "a\u2028b", "\ud800"])
		expect(() =>
			writeScriptlet({ ...own, rules: [{ group, role: "admin" }] }),
		).toThrow();
});

test("ambiguous project names get no standard group", () => {
	expect(memberGroup("Web")).toBe("incus-Web");
	for (const name of [
		"admins",
		"Viewers",
		"web-viewers",
		"a_b",
		"café",
		"a%2Fb",
	])
		expect(memberGroup(name)).toBeUndefined();
	expect(projectViewerGroup("web")).toBe("incus-web-viewers");
	const projects = ["admins", "web", "web-viewers"];
	expect(accessOf(standard, ["incus-web-viewers"], projects)).toEqual({
		projects: [{ name: "web", role: "viewer" }],
	});
	expect(accessOf(standard, ["incus-Admins", "web"], projects)).toEqual({
		projects: [],
	});
	expect(accessOf(own, ["Devs"], ["db", "web"]).projects).toEqual([
		{ name: "db", role: "viewer" },
		{ name: "web", role: "member" },
	]);
});

test("a scriptlet changed by hand is not taken for a generated one", () => {
	const script = writeScriptlet(own);
	expect(readScriptlet(`${script}\n`)).toEqual({ state: "ours", access: own });
	expect(readScriptlet(script.replace("return False", "return True"))).toEqual({
		state: "custom",
		access: own,
	});
	expect(
		readScriptlet("def authorize(details, object, entitlement): pass"),
	).toEqual({ state: "custom" });
	expect(readScriptlet("")).toEqual({ state: "none" });
});

test("turning sign-in on or off never leaves it open", () => {
	const change = enableChange(
		{
			issuer: " https://id.example/.well-known/openid-configuration",
			clientId: "incus",
			scopes: "openid groups,email",
		},
		standard,
	);
	expect(change).toEqual({
		"authorization.scriptlet": writeScriptlet(standard),
		"authorization.client.oidc": "scriptlet",
		"oidc.issuer": "https://id.example",
		"oidc.client.id": "incus",
		"oidc.scopes": "openid, groups, email",
	});
	expect(isOpenToAll(change)).toBe(false);
	expect(isOpenToAll({ ...change, "authorization.client.oidc": "" })).toBe(
		true,
	);
	expect(
		Object.keys(disableChange).every((key) => key.startsWith("oidc.")),
	).toBe(true);
	expect(sharesScriptlet(change)).toBe(false);
	expect(sharesScriptlet({ "authorization.client.default": "scriptlet" })).toBe(
		true,
	);
});
