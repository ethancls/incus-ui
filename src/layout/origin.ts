// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

export interface Origin {
	title: string;
	to: string;
	search: Record<string, unknown>;
}

let last: Origin | undefined;

const creating = (path: string) => path === "/new" || path.startsWith("/new/");

/** Keeps the last page seen before a creation form. */
export function visited(page: Origin): void {
	if (!creating(page.to)) last = page;
}

/** Where the person was before the form; nothing after a reload. */
export const origin = () => last;
