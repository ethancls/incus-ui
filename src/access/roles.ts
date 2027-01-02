// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type Action, holds } from "@/auth/rights";
import type { MessageKey } from "@/i18n/en";
import { type Role, ruleProblem } from "./groups.ts";

/** From the one that may do the most to the one that may do the least. */
export const roles: Role[] = ["admin", "operator", "user", "viewer"];

export const roleNames: Record<Role, MessageKey> = {
	admin: "Administrator",
	operator: "Operator",
	user: "User",
	viewer: "Viewer",
};

/** The lines of the comparison of the roles, each with the actions it stands for. */
export const capabilities: { label: MessageKey; actions: Action[] }[] = [
	{ label: "See instances and resources", actions: ["instance.view"] },
	{
		label: "Open the terminal, console and files",
		actions: ["instance.exec", "instance.console", "instance.files"],
	},
	{ label: "Start and stop", actions: ["instance.state"] },
	{
		label: "Create, change, delete",
		actions: ["instance.create", "instance.edit"],
	},
	{
		label: "Snapshots and backups",
		actions: ["instance.snapshot", "instance.backup"],
	},
	{
		label: "Manage the server, projects and access",
		actions: ["server.edit", "project.create", "project.edit"],
	},
];

export const allows = (role: Role, actions: Action[]) =>
	actions.every((action) => holds(role, action));

/** Where a role can be given, as the rules of the groups accept it. */
export const scopesOf = (role: Role) => ({
	server: !ruleProblem({ group: "group", role }, false),
	project: !ruleProblem({ group: "group", role, project: "project" }, false),
});

/** One line of who has access, as Incus answers it. */
export interface AccessEntry {
	identifier: string;
	provider: string;
	role: string;
}

// Incus writes the viewer role "view".
const accessOrder = ["admin", "operator", "user", "view", "viewer"];

const rank = (role: string) => {
	const at = accessOrder.indexOf(role);
	return at < 0 ? accessOrder.length : at;
};

/** Incus answers in no fixed order: by role, then by the name shown. */
export function sortAccess<T extends AccessEntry>(
	entries: T[],
	name: (entry: T) => string = (entry) => entry.identifier,
): T[] {
	return [...entries].sort(
		(a, b) =>
			rank(a.role) - rank(b.role) ||
			a.role.localeCompare(b.role) ||
			name(a).localeCompare(name(b)) ||
			a.identifier.localeCompare(b.identifier) ||
			a.provider.localeCompare(b.provider),
	);
}
