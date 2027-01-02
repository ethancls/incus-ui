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
