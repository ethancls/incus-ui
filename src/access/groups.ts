// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";

export type Role = "admin" | "member" | "viewer";

/** Gives one group of the provider a role, on one project or on the whole server. */
export interface GroupRule {
	group: string;
	role: Role;
	/** Always set for a member, never for an administrator. */
	project?: string;
}

export interface GroupAccess {
	/** The token claim that lists the groups of a person. */
	claim: string;
	/** Whether incus-admins, incus-viewers, incus-<project> and incus-<project>-viewers count. */
	standard: boolean;
	rules: GroupRule[];
}

export const prefix = "incus-";
export const adminGroup = "incus-admins";
export const viewerGroup = "incus-viewers";
const viewersSuffix = "-viewers";

/** Names the standard groups can carry without being mistaken for another group. */
const plain = /^[A-Za-z0-9.-]+$/;

/** The group whose members work in a project; none when the name would be ambiguous. */
export function memberGroup(project: string): string | undefined {
	const name = project.toLowerCase();
	if (
		!plain.test(project) ||
		name === "admins" ||
		name === "viewers" ||
		name.endsWith(viewersSuffix)
	)
		return;
	return prefix + project;
}

/** The group that reads a project; none when the name has special characters. */
export function projectViewerGroup(project: string): string | undefined {
	return plain.test(project) ? prefix + project + viewersSuffix : undefined;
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
	if (role === "member" && !project) return "project";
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
	projects: { name: string; role: "member" | "viewer" }[];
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
		if ((access.standard && has(memberGroup(name))) || given("member", name))
			result.projects.push({ name, role: "member" });
		else if (
			(access.standard && has(projectViewerGroup(name))) ||
			given("viewer", name)
		)
			result.projects.push({ name, role: "viewer" });
	}
	return result;
}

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
const settingsLine = ({ claim, standard, rules }: GroupAccess) =>
	settingsMark +
	JSON.stringify({
		version: 1,
		claim,
		standard,
		rules: rules.map(({ group, role, project }) => ({ group, role, project })),
	}).replace(
		/[^\x20-\x7e]/g,
		(unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
	);

/** Writes the authorization scriptlet that applies these groups. */
export function writeScriptlet(access: GroupAccess): string {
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
			settingsLine(access),
			"",
			`CLAIM = ${literal(claim)}`,
			`STANDARD = ${standard ? "True" : "False"}`,
			`ADMINS = ${everywhere("admin", adminGroup)}`,
			`VIEWERS = ${everywhere("viewer", viewerGroup)}`,
			`MEMBERS_OF = ${byProject(rules, "member")}`,
			`VIEWERS_OF = ${byProject(rules, "viewer")}`,
		].join("\n") +
		"\n" +
		body
	);
}

const body = `
PLAIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-"

# What a member may do in a project, by kind of object. Anything else is refused.
MEMBER = {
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
    if type(value) == "string":
        value = [value]
    if type(value) != "list":
        return []
    return [group for group in value if type(group) == "string" and group]

def any_in(names, groups):
    for name in names:
        if name in groups:
            return True
    return False

def is_plain(project):
    for character in project.elems():
        if character not in PLAIN:
            return False
    return project != ""

def is_member(groups, project):
    if any_in(MEMBERS_OF.get(project, []), groups):
        return True
    if not STANDARD or not is_plain(project):
        return False
    name = project.lower()
    if name in ["admins", "viewers"] or name.endswith("-viewers"):
        return False
    return "incus-" + project in groups

def is_viewer(groups, project):
    if any_in(VIEWERS_OF.get(project, []), groups):
        return True
    return STANDARD and is_plain(project) and "incus-" + project + "-viewers" in groups

# Whether these groups open at least one project, by name.
def opens_project(groups):
    for names in MEMBERS_OF.values() + VIEWERS_OF.values():
        if any_in(names, groups):
            return True
    for group in groups:
        if not group.startswith("incus-"):
            continue
        project = group[len("incus-"):]
        if is_member([group], project):
            return True
        if project.endswith("-viewers") and is_viewer([group], project[:-len("-viewers")]):
            return True
    return False

def reads_shared(details, groups, kind):
    if details.IsAllProjectsRequest or details.ProjectName == "default":
        return False
    if not is_member(groups, details.ProjectName) and not is_viewer(groups, details.ProjectName):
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
    if any_in(VIEWERS, groups):
        if entitlement == "can_view":
            return True
        if kind == "server" and entitlement in ["can_view_resources", "can_view_metrics"]:
            return True

    if kind in ["server", "storage_pool"]:
        return entitlement == "can_view" and opens_project(groups)
    if kind not in MEMBER:
        return False

    project = path.split("/")[0]
    if is_member(groups, project):
        return entitlement in MEMBER[kind]
    if entitlement != "can_view":
        return False
    return is_viewer(groups, project) or (project == "default" and reads_shared(details, groups, kind))
`;

export type Scriptlet =
	| { state: "none" }
	| { state: "ours"; access: GroupAccess }
	/** Written by hand, or ours and changed since; access holds what its header still says. */
	| { state: "custom"; access?: GroupAccess };

/** Recognises a scriptlet of this UI, and only when nothing in it was changed. */
export function readScriptlet(source: string | undefined): Scriptlet {
	const script = (source ?? "").replaceAll("\r\n", "\n").trim();
	if (!script) return { state: "none" };
	const line = script
		.split("\n", 5)
		.find((text) => text.startsWith(settingsMark));
	const access = line && readSettings(line.slice(settingsMark.length));
	if (!access) return { state: "custom" };
	try {
		if (writeScriptlet(access).trim() === script)
			return { state: "ours", access };
	} catch {
		return { state: "custom" };
	}
	return { state: "custom", access };
}

function readSettings(text: string): GroupAccess | undefined {
	let saved: unknown;
	try {
		saved = JSON.parse(text);
	} catch {
		return;
	}
	const { claim, standard, rules } = (saved ?? {}) as Partial<GroupAccess>;
	if (
		typeof claim !== "string" ||
		typeof standard !== "boolean" ||
		!Array.isArray(rules)
	)
		return;
	const roles: unknown[] = ["admin", "member", "viewer"];
	if (
		!rules.every(
			(rule) =>
				typeof rule?.group === "string" &&
				roles.includes(rule.role) &&
				["string", "undefined"].includes(typeof rule.project),
		)
	)
		return;
	return {
		claim,
		standard,
		rules: rules.map(({ group, role, project }) => ({ group, role, project })),
	};
}
