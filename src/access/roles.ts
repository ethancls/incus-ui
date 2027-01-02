// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { MessageKey } from "@/i18n/en";
import type { Role } from "./groups.ts";

/** From the one that may do the most to the one that may do the least. */
export const roles: Role[] = ["admin", "operator", "user", "viewer"];

export const roleNames: Record<Role, MessageKey> = {
	admin: "Administrator",
	operator: "Operator",
	user: "User",
	viewer: "Viewer",
};

export const roleDoes: Record<Role, MessageKey> = {
	admin: "Does everything, server settings included.",
	operator:
		"Creates, changes, starts, stops and backs up what is in a project.",
	user: "Uses the instances of a project: terminal, console and files.",
	viewer: "Reads everything, what may hold secrets included.",
};

export const roleDoesNot: Partial<Record<Role, MessageKey>> = {
	operator: "Not the project itself, its limits or the server.",
	user: "Does not change, start or stop them.",
	viewer: "No change, terminal, files or activity.",
};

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
