// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";
import type { Role } from "@/access/groups";
import { restoreProjectScope } from "@/projects/selection";

/**
 * What each action asks of Incus: the kind of object and the entitlement its
 * route checks in cmd/incusd, then the least role that holds it in the
 * authorization model of Incus.
 */
export const actions = {
	"instance.view": ["instance", "can_view", "viewer"],
	"server.edit": ["server", "can_edit", "admin"],
	"server.config": ["server", "can_view_sensitive", "viewer"],
	"integration.view": ["network_integration", "can_view", "viewer"],
	"project.create": ["server", "can_create_projects", "admin"],
	"project.edit": ["project", "can_edit", "admin"],
	"pool.create": ["server", "can_create_storage_pools", "admin"],
	"pool.edit": ["storage_pool", "can_edit", "admin"],
	"integration.create": ["server", "can_create_network_integrations", "admin"],
	"integration.edit": ["network_integration", "can_edit", "admin"],
	"instance.create": ["project", "can_create_instances", "operator"],
	"instance.edit": ["instance", "can_edit", "operator"],
	"instance.state": ["instance", "can_update_state", "operator"],
	"instance.snapshot": ["instance", "can_manage_snapshots", "operator"],
	"instance.backup": ["instance", "can_manage_backups", "operator"],
	"instance.exec": ["instance", "can_exec", "user"],
	"instance.console": ["instance", "can_access_console", "user"],
	"instance.files": ["instance", "can_access_files", "user"],
	"instance.connect": ["instance", "can_connect_tcp", "user"],
	"image.create": ["project", "can_create_images", "operator"],
	"image.edit": ["image", "can_edit", "operator"],
	"alias.create": ["project", "can_create_image_aliases", "operator"],
	"alias.edit": ["image_alias", "can_edit", "operator"],
	"profile.create": ["project", "can_create_profiles", "operator"],
	"profile.edit": ["profile", "can_edit", "operator"],
	"network.create": ["project", "can_create_networks", "operator"],
	"network.edit": ["network", "can_edit", "operator"],
	"acl.create": ["project", "can_create_network_acls", "operator"],
	"acl.edit": ["network_acl", "can_edit", "operator"],
	"address-set.create": [
		"project",
		"can_create_network_address_sets",
		"operator",
	],
	"address-set.edit": ["network_address_set", "can_edit", "operator"],
	"zone.create": ["project", "can_create_network_zones", "operator"],
	"zone.edit": ["network_zone", "can_edit", "operator"],
	"volume.create": ["project", "can_create_storage_volumes", "operator"],
	"volume.edit": ["storage_volume", "can_edit", "operator"],
	"volume.files": ["storage_volume", "can_access_files", "operator"],
	"bucket.create": ["project", "can_create_storage_buckets", "operator"],
	"bucket.edit": ["storage_bucket", "can_edit", "operator"],
	"operations.view": ["project", "can_view_operations", "user"],
	"events.view": ["project", "can_view_events", "user"],
} as const satisfies Record<
	string,
	readonly [kind: string, entitlement: string, role: Role]
>;

export type Action = keyof typeof actions;

const rank: Record<Role, number> = {
	viewer: 1,
	user: 2,
	operator: 3,
	admin: 4,
};

/** Whether a role is enough for an action, on what it covers. */
export const holds = (role: Role, action: Action) =>
	rank[role] >= rank[actions[action][2]];

/** A project without one of these keeps such objects in the default project. */
const features: Record<string, string> = {
	image: "features.images",
	alias: "features.images",
	profile: "features.profiles",
	network: "features.networks",
	acl: "features.networks",
	"address-set": "features.networks",
	zone: "features.networks.zones",
	volume: "features.storage.volumes",
	bucket: "features.storage.buckets",
};

/** "unknown" is an answer Incus could not give, which is never taken for a refusal. */
type Known = Role | "unknown";

interface Rights {
	/** Left out until the first question is asked. */
	server?: "asking" | "admin" | "limited" | "unknown";
	/**
	 * Whether the answer for an instance that does not exist holds for its whole
	 * project. OpenFGA refuses every object it was not told about.
	 */
	exact: boolean;
	/** Whether this person reads the whole server, and not only some projects. */
	everywhere: boolean;
	/** Whether Incus gives this person its own configuration. */
	configured: boolean;
	/** The projects this person can see, with what they keep for themselves. */
	projects: Record<string, Record<string, string>>;
	/** By project, or by project and instance. */
	roles: Record<string, Known>;
}

const nothing: Rights = {
	exact: false,
	everywhere: false,
	configured: false,
	projects: {},
	roles: {},
};

let rights = nothing;
const listeners = new Set<() => void>();

/** New functions each time the rights change, so what was drawn from the last ones is drawn again. */
const askers = () => ({
	answer: ((...asked) => answer(...asked)) as typeof answer,
	can: ((...asked) => answer(...asked) === true) as Can,
});
let current = askers();

function publish(next: Partial<Rights>) {
	rights = { ...rights, ...next };
	current = askers();
	for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

const read = (path: string) =>
	fetch(path, {
		credentials: "include",
		cache: "no-store",
		signal: AbortSignal.timeout(8000),
	});

/**
 * Whether Incus lets this person past the door of a route, told by a plain read.
 * It checks the right before it looks for the object, so "not found" is a yes.
 */
async function opens(path: string): Promise<boolean | undefined> {
	try {
		const response = await read(path);
		if (response.status === 403) {
			const { error } = await response.json();
			// An authorization server that is down refuses everyone.
			return /offline/i.test(error ?? "") ? undefined : false;
		}
		if (response.status === 401 || response.status >= 500) return undefined;
		if (response.status !== 404) return true;
		// "Instance not found" is said behind the door, "not found" where there is no door.
		const { error } = await response.json();
		return /^not found$/i.test(error ?? "") ? undefined : true;
	} catch {
		return undefined;
	}
}

/** Nothing has this name; no instance can, for Incus allows no underscore in one. */
const NOBODY = "incus-ui_rights";

const instanceUrl = (project: string, name: string, sub = "") =>
	`/1.0/instances/${encodeURIComponent(name)}${sub}?project=${encodeURIComponent(project)}`;

/** Two reads tell the three roles of a project apart: one for operators, one for users. */
async function askRole(project: string, name = NOBODY): Promise<Known> {
	const edits = await opens(instanceUrl(project, name, "/nvram"));
	if (edits === undefined) return "unknown";
	if (edits) return "operator";
	const runs = await opens(instanceUrl(project, name, "/logs/exec-output"));
	if (runs === undefined) return "unknown";
	return runs ? "user" : "viewer";
}

const asked = new Map<string, Promise<void>>();

/** Asks once for each project, or each instance where projects cannot answer. */
function learnRole(project: string, name?: string): Promise<void> {
	const key = name === undefined ? project : `${project}/${name}`;
	let asking = asked.get(key);
	if (!asking) {
		asking = askRole(project, name).then((role) =>
			publish({ roles: { ...rights.roles, [key]: role } }),
		);
		asked.set(key, asking);
	}
	return asking;
}

/** Beyond this many projects at once, each one is asked about when it shows up. */
const AT_ONCE = 20;

async function learn(configured: boolean): Promise<void> {
	// Warnings are for those who administer the server, and for nobody else.
	const admin = await opens("/1.0/warnings");
	if (admin !== false) {
		publish({ server: admin ? "admin" : "unknown" });
		return;
	}
	let projects: Rights["projects"];
	try {
		const { metadata } = await (await read("/1.0/projects?recursion=1")).json();
		projects = Object.fromEntries(
			(metadata as { name: string; config?: Record<string, string> }[]).map(
				({ name, config }) => [name, config ?? {}],
			),
		);
	} catch {
		publish({ server: "unknown" });
		return;
	}
	const names = Object.keys(projects);
	const exact =
		!names[0] || (await opens(instanceUrl(names[0], NOBODY))) === true;
	asked.clear();
	const { project } = restoreProjectScope();
	const first = project === undefined ? names.slice(0, AT_ONCE) : [project];
	// Kept aside until they are complete, so a second look never blinks.
	const roles: Rights["roles"] = {};
	if (exact)
		for (const name of first.filter((item) => item in projects))
			roles[name] = await askRole(name);
	for (const name of Object.keys(roles)) asked.set(name, Promise.resolve());
	// Integrations belong to no project: only who reads the whole server opens one.
	const everywhere =
		configured || (await opens(`/1.0/network-integrations/${NOBODY}`)) === true;
	publish({
		server: "limited",
		exact,
		everywhere,
		configured,
		projects,
		roles,
	});
}

let learning: Promise<void> | undefined;
let learnt = 0;

/**
 * Finds out what this person may do, before the first page shows; it only reads.
 * Incus gives the server configuration to those who read the whole server.
 */
export function learnRights(configured = rights.configured): Promise<void> {
	if (!learning) {
		if (!rights.server) publish({ server: "asking" });
		learnt = Date.now();
		learning = learn(configured);
	}
	return learning;
}

/** Incus refused a change that looked allowed: the role may have changed since. */
export function rightsRefused(): void {
	if (!learning || Date.now() - learnt < 10_000) return;
	learning = undefined;
	void learnRights();
}

/** The project whose rights count: what a project does not keep itself is in the default one. */
function ownerOf(action: Action, project: string): string {
	const feature = features[action.split(".")[0] ?? ""];
	return !feature ||
		project === "default" ||
		rights.projects[project]?.[feature] === "true"
		? project
		: "default";
}

/** Nothing is returned while Incus is being asked. */
function answer(
	action: Action,
	project?: string,
	instance?: string,
): boolean | undefined {
	if (rights.server !== "limited")
		return rights.server === "asking" ? undefined : true;
	const [, , least] = actions[action];
	if (action === "server.edit") return false;
	if (action === "server.config") return rights.configured;
	if (action === "integration.view") return rights.everywhere;
	if (!rights.exact) {
		// Only the instance itself can answer, and only for what is asked of instances.
		if (!project || !instance || !action.startsWith("instance.")) return true;
		const role = rights.roles[`${project}/${instance}`];
		if (!role) return void learnRole(project, instance);
		return role === "unknown" || rank[role] >= rank[least];
	}
	if (least === "admin") return false;
	const one = (name: string): boolean | undefined => {
		const owner = ownerOf(action, name);
		if (!(owner in rights.projects)) return false;
		const role = rights.roles[owner];
		if (!role) return void learnRole(owner);
		return role === "unknown" || rank[role] >= rank[least];
	};
	if (project !== undefined) return one(project);
	const answers = Object.keys(rights.projects).map(one);
	return (
		answers.includes(true) || (answers.includes(undefined) ? undefined : false)
	);
}

/**
 * Whether to offer an action, on one project or on any of them. Incus alone
 * protects the server: this only keeps from offering what it would refuse.
 */
export type Can = (
	action: Action,
	project?: string,
	instance?: string,
) => boolean;

/** The same, with nothing while Incus is being asked. */
export const useAnswer = (): typeof answer =>
	useSyncExternalStore(subscribe, () => current).answer;

export const useCan = (): Can =>
	useSyncExternalStore(subscribe, () => current).can;

export interface Roles {
	/** The role held on the whole server. */
	server?: "admin" | "viewer";
	/** Every role that is certain, by project. */
	projects: { name: string; role: Role }[];
}

/** The roles of this person, when Incus's answers leave no doubt. */
export function useRoles(): Roles | undefined {
	const { server, exact, everywhere, roles, projects } = useSyncExternalStore(
		subscribe,
		() => rights,
	);
	if (server === "admin") return { server, projects: [] };
	if (server !== "limited" || !exact) return;
	return {
		server: everywhere ? "viewer" : undefined,
		projects: Object.keys(projects).flatMap((name) => {
			const role = roles[name];
			return role && role !== "unknown" && !(everywhere && role === "viewer")
				? [{ name, role }]
				: [];
		}),
	};
}

/** Starts over, for tests. */
export function forgetRights(): void {
	publish(nothing);
	rights = nothing;
	learning = undefined;
	learnt = 0;
	asked.clear();
}
