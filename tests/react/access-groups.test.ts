// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import {
	accessOf,
	adminGroup,
	type GroupAccess,
	keepsAdmins,
	operatorGroup,
	projectUserGroup,
	projectViewerGroup,
	readScriptlet,
	viewerGroup,
	writeScriptlet,
} from "../../src/access/groups.ts";
import { bodyV1 } from "../../src/access/groups-v1.ts";
import {
	allows,
	capabilities,
	roles,
	scopesOf,
} from "../../src/access/roles.ts";
import {
	disableChange,
	enableChange,
	isOpenToAll,
	sharesScriptlet,
} from "../../src/access/sign-in.ts";
import { actions } from "../../src/auth/rights.ts";
import { incusRoles } from "./support/incus-roles.ts";

const standard: GroupAccess = { claim: "groups", standard: true, rules: [] };
const own: GroupAccess = {
	claim: "roles",
	standard: false,
	rules: [
		{ group: "Admins", role: "admin" },
		{ group: "Devs", role: "operator", project: "web" },
		{ group: "Devs", role: "viewer", project: "db" },
	],
};

test("group and project names cannot leave their string in the scriptlet", () => {
	const plain = writeScriptlet({
		...own,
		rules: [{ group: "g", role: "operator", project: "p" }],
	});
	const hostile = writeScriptlet({
		...own,
		rules: [
			{
				group: 'x"], "y": ["incus" # \\" é😀',
				role: "operator",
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
	expect(operatorGroup("Web")).toBe("incus-Web");
	for (const name of [
		"admins",
		"Viewers",
		"web-viewers",
		"Users",
		"web-users",
		"a_b",
		"café",
		"a%2Fb",
	])
		expect(operatorGroup(name)).toBeUndefined();
	expect(projectViewerGroup("web")).toBe("incus-web-viewers");
	expect(projectUserGroup("web")).toBe("incus-web-users");
	const projects = ["admins", "web", "web-users", "web-viewers"];
	expect(accessOf(standard, ["incus-web-users"], projects)).toEqual({
		projects: [{ name: "web", role: "user" }],
	});
	expect(accessOf(standard, ["incus-web-viewers"], projects)).toEqual({
		projects: [{ name: "web", role: "viewer" }],
	});
	expect(accessOf(standard, ["incus-Admins", "web"], projects)).toEqual({
		projects: [],
	});
	expect(accessOf(own, ["Devs"], ["db", "web"]).projects).toEqual([
		{ name: "db", role: "viewer" },
		{ name: "web", role: "operator" },
	]);
});

test("a scriptlet changed by hand is not taken for a generated one", () => {
	const script = writeScriptlet(own);
	expect(readScriptlet(`${script}\n`)).toEqual({
		state: "ours",
		access: own,
		version: 2,
	});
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

interface Question {
	groups: string[];
	project: string;
	object: string;
	entitlement: string;
}

/** Runs the scriptlet: Starlark is close enough to Python for what it uses. */
function decide(script: string, questions: Question[]): boolean[] {
	const program = `
import json, sys, types
script, questions = json.load(sys.stdin)
scope = {}
exec(script, scope)
print(json.dumps([scope["authorize"](types.SimpleNamespace(
    Protocol="oidc", Claims={"groups": q["groups"]}, ProjectName=q["project"],
    IsAllProjectsRequest=False, Method="GET", Path="/1.0"), q["object"], q["entitlement"])
    for q in questions]))`;
	return JSON.parse(
		execFileSync("python3", ["-I", "-c", program], {
			input: JSON.stringify([script, questions]),
			encoding: "utf8",
			maxBuffer: 1 << 26,
		}),
	);
}

/** The groups that the first setup proposes, by role. */
const proposed = {
	admin: adminGroup,
	operator: operatorGroup("web") ?? "",
	user: projectUserGroup("web") ?? "",
	viewer: projectViewerGroup("web") ?? "",
	"viewer-all": viewerGroup,
};

const objectsOf = (project: string) => {
	const inProject = (kind: string) =>
		kind === "project"
			? project
			: [
					project,
					...({
						storage_bucket: ["pool", "x"],
						storage_volume: ["pool", "custom", "x"],
					}[kind] ?? ["x"]),
				].join("/");
	const ofServer: Record<string, string> = {
		server: "incus",
		storage_pool: "pool",
		certificate: "abc",
		network_integration: "ovn",
	};
	return Object.keys(incusRoles.entitlements).map(
		(kind) => `${kind}:${ofServer[kind] ?? inProject(kind)}`,
	);
};

test.each(
	Object.entries(proposed),
)("the first setup gives %s exactly what Incus gives this role", (role, group) => {
	const own: GroupAccess = {
		claim: "groups",
		standard: false,
		rules: [
			role === "viewer-all"
				? { group: "mine", role: "viewer" }
				: role === "admin"
					? { group: "mine", role }
					: {
							group: "mine",
							role: role as "operator" | "user" | "viewer",
							project: "web",
						},
		],
	};
	const cases = ["web", "other"].flatMap((project) =>
		objectsOf(project).flatMap((object) => {
			const kind = object.split(":")[0];
			const known = object
				.replace(/:web(?=\/|$)/, ":PROJECT")
				.replace(/:other(?=\/|$)/, ":q");
			return incusRoles.entitlements[kind].map((entitlement) => ({
				project,
				object,
				entitlement,
				expected: !!incusRoles.allowed[role][known]?.includes(entitlement),
			}));
		}),
	);
	expect(cases.some(({ expected }) => expected)).toBe(true);
	for (const [access, held] of [
		[standard, group],
		[own, "mine"],
	] as const) {
		const answers = decide(
			writeScriptlet(access),
			cases.map((question) => ({ ...question, groups: [held] })),
		);
		const wrong = cases.filter(
			({ expected }, index) => answers[index] !== expected,
		);
		expect(wrong).toEqual([]);
		const { everywhere, projects } = accessOf(access, [held], ["other", "web"]);
		expect(
			everywhere === "viewer"
				? "viewer-all"
				: (everywhere ?? projects.map(({ name, role }) => `${name} ${role}`)),
		).toEqual(everywhere ? role : [`web ${role}`]);
	}
});

test("a group that two projects could claim opens only the one it names", () => {
	const script = writeScriptlet(standard);
	const view = (group: string, project: string) => ({
		groups: [group],
		project,
		object: `instance:${project}/x`,
		entitlement: "can_exec",
	});
	expect(
		decide(script, [
			view("incus-web-users", "web"),
			view("incus-web-users", "web-users"),
			view("incus-users", "users"),
			view("incus-web-viewers", "web-viewers"),
		]),
	).toEqual([true, false, false, false]);
});

/** As version 1 wrote it: its body may never change, or servers that run it look hand-written. */
const versionOne = `# Written by Incus UI. Change it in Access > Sign-in settings.
# A change made here turns it into a hand-written scriptlet.
# incus-ui-access: {"version":1,"claim":"groups","standard":false,"rules":[{"group":"Admins","role":"admin"},{"group":"Devs","role":"member","project":"web"},{"group":"Users","role":"viewer"}]}

CLAIM = "groups"
STANDARD = False
ADMINS = ["Admins"]
VIEWERS = ["Users"]
MEMBERS_OF = {
    "web": ["Devs"],
}
VIEWERS_OF = {}
${bodyV1}`;

test("a version 1 scriptlet stays ours, with members read as operators", () => {
	expect(createHash("sha256").update(bodyV1).digest("hex")).toBe(
		"14b83579c58dbea136cf0a2893bd8bc990a403430cebc687b4f2c1cabdaeb889",
	);
	const access: GroupAccess = {
		claim: "groups",
		standard: false,
		rules: [
			{ group: "Admins", role: "admin" },
			{ group: "Devs", role: "operator", project: "web" },
			{ group: "Users", role: "viewer" },
		],
	};
	expect(readScriptlet(versionOne)).toEqual({
		state: "ours",
		access,
		version: 1,
	});
	expect(readScriptlet(versionOne.replace("can_exec", "can_edit")).state).toBe(
		"custom",
	);
	expect(readScriptlet(writeScriptlet(access))).toEqual({
		state: "ours",
		access,
		version: 2,
	});
});

test("only rules that keep every administrator group are known to keep the person", () => {
	const more: GroupAccess = {
		...own,
		rules: [...own.rules, { group: "Ops", role: "admin" }],
	};
	expect(keepsAdmins(own, more)).toBe(true);
	expect(keepsAdmins(more, own)).toBe(false);
	expect(keepsAdmins(own, { ...own, claim: "groups" })).toBe(false);
	expect(keepsAdmins(undefined, own)).toBe(false);
});

test("the comparison of the roles says what the scriptlet allows", () => {
	for (const role of roles) {
		const scopes = scopesOf(role);
		const access: GroupAccess = {
			claim: "groups",
			standard: false,
			rules: [
				{ group: "mine", role, project: scopes.server ? undefined : "web" },
			],
		};
		const lines = capabilities.flatMap((line) =>
			line.actions.map((action) => ({
				action,
				shown: allows(role, line.actions),
			})),
		);
		const answers = decide(
			writeScriptlet(access),
			lines.map(({ action }) => {
				const [kind, entitlement] = actions[action];
				const object =
					kind === "server"
						? "server:incus"
						: kind === "project"
							? "project:web"
							: `${kind}:web/x`;
				return { groups: ["mine"], project: "web", object, entitlement };
			}),
		);
		expect(
			lines.map(({ action }, index) => [role, action, answers[index]]),
		).toEqual(lines.map(({ action, shown }) => [role, action, shown]));
		const { everywhere } = accessOf(access, ["mine"], ["web"]);
		expect(!!everywhere).toBe(scopes.server);
		const onProject: GroupAccess = {
			...access,
			rules: [{ group: "mine", role, project: "web" }],
		};
		expect(accessOf(onProject, ["mine"], ["web"]).projects.length === 1).toBe(
			scopes.project,
		);
	}
	expect(scopesOf("viewer")).toEqual({ server: true, project: true });
});
