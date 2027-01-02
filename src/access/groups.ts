// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { bodyV1 } from "./groups-v1.ts";

/** The roles Incus defines for its own authorization model, with the same meaning. */
export type Role = "admin" | "operator" | "user" | "viewer";

/** Gives one group of the provider a role, on one project or on the whole server. */
export interface GroupRule {
	group: string;
	role: Role;
	/** Always set for an operator and a user, never for an administrator. */
	project?: string;
}

export interface GroupAccess {
	/** The token claim that lists the groups of a person. */
	claim: string;
	/** Whether incus-admins, incus-viewers, incus-<project>, incus-<project>-users and incus-<project>-viewers count. */
	standard: boolean;
	rules: GroupRule[];
}

export const prefix = "incus-";
export const adminGroup = "incus-admins";
export const viewerGroup = "incus-viewers";
const usersSuffix = "-users";
const viewersSuffix = "-viewers";

/** Names the standard groups can carry without being mistaken for another group. */
const plain = /^[A-Za-z0-9.-]+$/;

/** The group whose members operate a project; none when the name would be ambiguous. */
export function operatorGroup(project: string): string | undefined {
	const name = project.toLowerCase();
	if (
		!plain.test(project) ||
		["admins", "users", "viewers"].includes(name) ||
		name.endsWith(usersSuffix) ||
		name.endsWith(viewersSuffix)
	)
		return;
	return prefix + project;
}

/** The group that uses the instances of a project; none when the name has special characters. */
export function projectUserGroup(project: string): string | undefined {
	return plain.test(project) ? prefix + project + usersSuffix : undefined;
}

/** The group that reads a project; none when the name has special characters. */
export function projectViewerGroup(project: string): string | undefined {
	return plain.test(project) ? prefix + project + viewersSuffix : undefined;
}

/** Projects whose operators were in a group that now names the users of another project. */
export const takenByUsers = (projects: readonly { name: string }[]) =>
	projects
		.map(({ name }) => name)
		.filter((name) => plain.test(name) && /(^|-)users$/i.test(name));

/** The groups whose people administer the server. */
export const adminGroups = ({ standard, rules }: GroupAccess): string[] => [
	...(standard ? [adminGroup] : []),
	...rules.filter(({ role }) => role === "admin").map(({ group }) => group),
];

/** Whether everyone who administers the server with these rules still does with the next ones. */
export function keepsAdmins(
	now: GroupAccess | undefined,
	next: GroupAccess,
): boolean {
	const kept = adminGroups(next);
	return (
		!!now &&
		now.claim === next.claim &&
		adminGroups(now).every((group) => kept.includes(group))
	);
}

export type RuleProblem = "group" | "project" | "standard";

/** Why a rule cannot be used as it is. */
export function ruleProblem(
	{ group, role, project }: GroupRule,
	standard: boolean,
): RuleProblem | undefined {
	if (!isPlainText(group) || group !== group.trim()) return "group";
	if (standard && group.toLowerCase().startsWith(prefix)) return "standard";
	if (role === "admin" ? project !== undefined : project === "")
		return "project";
	if ((role === "operator" || role === "user") && !project) return "project";
	if (project !== undefined && (!isPlainText(project) || project.includes("/")))
		return "project";
}

/** One line of text that every parser reads the same way. */
export const isPlainText = (value: string) =>
	value.length > 0 &&
	value.length <= 256 &&
	!/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);

export interface AccessResult {
	/** A role held on the whole server. */
	everywhere?: "admin" | "viewer";
	projects: { name: string; role: Exclude<Role, "admin"> }[];
}

/** What these groups open, decided the same way as the generated scriptlet. */
export function accessOf(
	access: GroupAccess,
	groups: readonly string[],
	projects: readonly string[],
): AccessResult {
	const has = (group: string | undefined) =>
		group !== undefined && groups.includes(group);
	const given = (role: Role, project?: string) =>
		access.rules.some(
			(rule) =>
				rule.role === role && rule.project === project && has(rule.group),
		);
	if ((access.standard && has(adminGroup)) || given("admin"))
		return { everywhere: "admin", projects: [] };
	const result: AccessResult = { projects: [] };
	if ((access.standard && has(viewerGroup)) || given("viewer"))
		result.everywhere = "viewer";
	for (const name of projects) {
		if (
			(access.standard && has(operatorGroup(name))) ||
			given("operator", name)
		)
			result.projects.push({ name, role: "operator" });
		else if (
			(access.standard && has(projectUserGroup(name))) ||
			given("user", name)
		)
			result.projects.push({ name, role: "user" });
		else if (
			(access.standard && has(projectViewerGroup(name))) ||
			given("viewer", name)
		)
			result.projects.push({ name, role: "viewer" });
	}
	return result;
}

/** In version 1 an operator was called a member, and viewers did not read what may hold secrets. */
export type Version = 1 | 2;

const settingsMark = "# incus-ui-access: ";

/** A Starlark string literal in plain ASCII, whatever the text holds. */
function literal(value: string): string {
	let text = "";
	for (const character of value) {
		const code = character.codePointAt(0) ?? 0;
		if (character === '"' || character === "\\") text += `\\${character}`;
		else if (code >= 0x20 && code < 0x7f) text += character;
		else if (code <= 0xffff) text += `\\u${code.toString(16).padStart(4, "0")}`;
		else text += `\\U${code.toString(16).padStart(8, "0")}`;
	}
	return `"${text}"`;
}

const list = (values: Iterable<string>) =>
	`[${[...new Set(values)].sort().map(literal).join(", ")}]`;

/** A dictionary of projects to the groups that open them. */
function byProject(rules: readonly GroupRule[], role: Role): string {
	const projects = new Map<string, string[]>();
	for (const rule of rules) {
		if (rule.role !== role || rule.project === undefined) continue;
		projects.set(rule.project, [
			...(projects.get(rule.project) ?? []),
			rule.group,
		]);
	}
	if (!projects.size) return "{}";
	const lines = [...projects]
		.sort(([a], [b]) => (a < b ? -1 : 1))
		.map(([project, groups]) => `    ${literal(project)}: ${list(groups)}`);
	return `{\n${lines.join(",\n")},\n}`;
}

/** JSON on one ASCII line, so that it cannot end the comment that carries it. */
const settingsLine = (
	{ claim, standard, rules }: GroupAccess,
	version: Version,
) =>
	settingsMark +
	JSON.stringify({
		version,
		claim,
		standard,
		rules: rules.map(({ group, role, project }) => ({
			group,
			role: version === 1 && role === "operator" ? "member" : role,
			project,
		})),
	}).replace(
		/[^\x20-\x7e]/g,
		(unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
	);

/** Writes the authorization scriptlet that applies these groups. */
export const writeScriptlet = (access: GroupAccess) => write(access, 2);

function write(access: GroupAccess, version: Version): string {
	const { claim, standard, rules } = access;
	if (
		!isPlainText(claim) ||
		rules.some((rule) => ruleProblem(rule, standard) !== undefined)
	)
		throw new Error(
			translate("These groups cannot be written to a scriptlet."),
		);
	const everywhere = (role: Role, group: string) =>
		list([
			...(standard ? [group] : []),
			...rules
				.filter((rule) => rule.role === role && rule.project === undefined)
				.map((rule) => rule.group),
		]);
	return (
		[
			"# Written by Incus UI. Change it in Access > Sign-in settings.",
			"# A change made here turns it into a hand-written scriptlet.",
			settingsLine(access, version),
			"",
			`CLAIM = ${literal(claim)}`,
			`STANDARD = ${standard ? "True" : "False"}`,
			`ADMINS = ${everywhere("admin", adminGroup)}`,
			`VIEWERS = ${everywhere("viewer", viewerGroup)}`,
			...(version === 1
				? [`MEMBERS_OF = ${byProject(rules, "operator")}`]
				: [
						`OPERATORS_OF = ${byProject(rules, "operator")}`,
						`USERS_OF = ${byProject(rules, "user")}`,
					]),
			`VIEWERS_OF = ${byProject(rules, "viewer")}`,
		].join("\n") +
		"\n" +
		(version === 1 ? bodyV1 : body)
	);
}

const body = `
PLAIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-"

# The roles of Incus in a project, by kind of object. Anything else is refused.
OPERATOR = {
    "project": [
        "can_view",
        "can_view_events",
        "can_view_operations",
        "can_create_image_aliases",
        "can_create_images",
        "can_create_instances",
        "can_create_network_acls",
        "can_create_network_address_sets",
        "can_create_network_zones",
        "can_create_networks",
        "can_create_profiles",
        "can_create_storage_buckets",
        "can_create_storage_volumes",
    ],
    "instance": [
        "can_view",
        "can_view_sensitive",
        "can_edit",
        "can_access_console",
        "can_access_files",
        "can_connect_nbd",
        "can_connect_sftp",
        "can_connect_tcp",
        "can_exec",
        "can_manage_backups",
        "can_manage_snapshots",
        "can_update_state",
    ],
    "profile": ["can_view", "can_view_sensitive", "can_edit"],
    "image": ["can_view", "can_edit"],
    "image_alias": ["can_view", "can_edit"],
    "network": ["can_view", "can_edit"],
    "network_acl": ["can_view", "can_edit"],
    "network_address_set": ["can_view", "can_edit"],
    "network_zone": ["can_view", "can_edit"],
    "storage_bucket": ["can_view", "can_edit", "can_manage_backups"],
    "storage_volume": [
        "can_view",
        "can_edit",
        "can_access_files",
        "can_connect_nbd",
        "can_connect_sftp",
        "can_manage_backups",
        "can_manage_snapshots",
    ],
}

# What a user may do besides viewing.
USER = {
    "project": ["can_view_events", "can_view_operations"],
    "instance": [
        "can_access_console",
        "can_access_files",
        "can_connect_nbd",
        "can_connect_sftp",
        "can_connect_tcp",
        "can_exec",
    ],
}

# The objects whose viewers also read what may hold secrets.
SENSITIVE = ["server", "instance", "profile"]

# The pages of the API where a project reads what it shares with the default project.
SHARED = {
    "image": "/1.0/images",
    "network": "/1.0/network",
    "network_zone": "/1.0/network-zones",
    "profile": "/1.0/profiles",
    "storage_bucket": "/buckets",
    "storage_volume": "/volumes",
}

def groups_of(details):
    value = details.Claims.get(CLAIM)
    if type(value) == type(""):
        value = [value]
    if type(value) != type([]):
        return []
    return [group for group in value if type(group) == type("") and group]

def any_in(names, groups):
    for name in names:
        if name in groups:
            return True
    return False

def is_plain(project):
    for index in range(len(project)):
        if project[index] not in PLAIN:
            return False
    return project != ""

def is_operator(groups, project):
    if any_in(OPERATORS_OF.get(project, []), groups):
        return True
    if not STANDARD or not is_plain(project):
        return False
    name = project.lower()
    if name in ["admins", "users", "viewers"] or name.endswith("-users") or name.endswith("-viewers"):
        return False
    return "incus-" + project in groups

def is_user(groups, project):
    if any_in(USERS_OF.get(project, []), groups):
        return True
    return STANDARD and is_plain(project) and "incus-" + project + "-users" in groups

def is_viewer(groups, project):
    if any_in(VIEWERS_OF.get(project, []), groups):
        return True
    return STANDARD and is_plain(project) and "incus-" + project + "-viewers" in groups

# Whether these groups open at least one project, by name.
def opens_project(groups):
    for projects in [OPERATORS_OF, USERS_OF, VIEWERS_OF]:
        for names in projects.values():
            if any_in(names, groups):
                return True
    for group in groups:
        if not group.startswith("incus-"):
            continue
        project = group[len("incus-"):]
        if is_operator([group], project):
            return True
        if project.endswith("-users") and is_user([group], project[:-len("-users")]):
            return True
        if project.endswith("-viewers") and is_viewer([group], project[:-len("-viewers")]):
            return True
    return False

def views(groups, project):
    return is_operator(groups, project) or is_user(groups, project) or is_viewer(groups, project)

def reads_shared(details, groups, kind):
    if details.IsAllProjectsRequest or details.ProjectName == "default":
        return False
    if not views(groups, details.ProjectName):
        return False
    # Creating an instance checks the image and profiles it uses.
    if kind in ["image", "profile"] and details.Path.startswith("/1.0/instances"):
        return True
    return details.Method == "GET" and kind in SHARED and SHARED[kind] in details.Path

def authorize(details, object, entitlement):
    if details.Protocol != "oidc":
        return False
    groups = groups_of(details)
    if not groups:
        return False
    if any_in(ADMINS, groups):
        return True

    kind, _, path = object.partition(":")
    everywhere = any_in(VIEWERS, groups)
    if everywhere and entitlement == "can_view":
        return True
    if everywhere and entitlement == "can_view_sensitive" and kind in SENSITIVE:
        return True

    if kind == "server":
        if entitlement not in ["can_view", "can_view_metrics", "can_view_resources"]:
            return False
        return everywhere or opens_project(groups)
    if kind == "storage_pool":
        return entitlement == "can_view" and opens_project(groups)
    if kind not in OPERATOR:
        return False

    project = path.split("/")[0]
    if is_operator(groups, project):
        return entitlement in OPERATOR[kind]
    if is_user(groups, project) and entitlement in USER.get(kind, []):
        return True
    if entitlement == "can_view_sensitive":
        return kind in SENSITIVE and views(groups, project)
    if entitlement != "can_view":
        return False
    return views(groups, project) or (project == "default" and reads_shared(details, groups, kind))
`;

export type Scriptlet =
	| { state: "none" }
	| { state: "ours"; access: GroupAccess; version: Version }
	/** Written by hand, or ours and changed since; access holds what its header still says. */
	| { state: "custom"; access?: GroupAccess };

/** Recognises a scriptlet of this UI, and only when nothing in it was changed. */
export function readScriptlet(source: string | undefined): Scriptlet {
	const script = (source ?? "").replaceAll("\r\n", "\n").trim();
	if (!script) return { state: "none" };
	const line = script
		.split("\n", 5)
		.find((text) => text.startsWith(settingsMark));
	const settings = line && readSettings(line.slice(settingsMark.length));
	if (!settings) return { state: "custom" };
	const { access, version } = settings;
	try {
		if (write(access, version).trim() === script)
			return { state: "ours", access, version };
	} catch {
		return { state: "custom" };
	}
	return { state: "custom", access };
}

function readSettings(
	text: string,
): { access: GroupAccess; version: Version } | undefined {
	let saved: unknown;
	try {
		saved = JSON.parse(text);
	} catch {
		return;
	}
	const { version, claim, standard, rules } = (saved ?? {}) as Partial<
		GroupAccess & { version: Version }
	>;
	if (
		(version !== 1 && version !== 2) ||
		typeof claim !== "string" ||
		typeof standard !== "boolean" ||
		!Array.isArray(rules)
	)
		return;
	const roles: Record<string, Role> =
		version === 1
			? { admin: "admin", member: "operator", viewer: "viewer" }
			: {
					admin: "admin",
					operator: "operator",
					user: "user",
					viewer: "viewer",
				};
	if (
		!rules.every(
			(rule) =>
				typeof rule?.group === "string" &&
				Object.hasOwn(roles, rule.role) &&
				["string", "undefined"].includes(typeof rule.project),
		)
	)
		return;
	return {
		version,
		access: {
			claim,
			standard,
			rules: rules.map(({ group, role, project }) => ({
				group,
				role: roles[role],
				project,
			})),
		},
	};
}
