// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Action, useAnswer } from "@/auth/rights";
import { createAction, kindOf } from "@/create/store";

type Ask = ReturnType<typeof useAnswer>;

/** What a page is for, when it is for some people only. Other pages are for everyone. */
function needs(
	pathname: string,
	search: Record<string, unknown>,
): [action: Action, project?: string, name?: string][] {
	const [area, second, third, tab] = pathname
		.split("/")
		.filter(Boolean)
		.map(decodeURIComponent);
	if (area === "access") return [["server.edit"]];
	// Incus keeps events and operations from a viewer.
	if (area === "activity") return [["events.view"]];
	if (area === "settings" && search.tab === "configuration")
		return [["server.config"]];
	if (area === "settings" && search.tab === "history") return [["server.edit"]];
	if (area === "networks" && second === "integrations")
		return [["integration.view"]];
	if (area === "new") {
		const kind = kindOf(second ?? "instance");
		return kind ? [[createAction(kind)]] : [];
	}
	if (area === "instances" && second && third) {
		if (tab === "files") return [["instance.files", second, third]];
		if (tab === "terminal")
			return [
				[
					search.view === "console" ? "instance.console" : "instance.exec",
					second,
					third,
				],
			];
	}
	return [];
}

/** Whether a page is worth opening; nothing while Incus is being asked. */
export function reach(
	ask: Ask,
	to: string,
	search: Record<string, unknown> = {},
): boolean | undefined {
	const answers = needs(to, search).map((need) => ask(...need));
	return answers.includes(false)
		? false
		: answers.includes(undefined)
			? undefined
			: true;
}
