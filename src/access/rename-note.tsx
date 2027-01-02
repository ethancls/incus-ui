// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { readServerSettings } from "./api";
import {
	operatorGroup,
	projectUserGroup,
	projectViewerGroup,
} from "./groups.ts";
import { activeGroups } from "./sign-in.ts";
import { useLoaded } from "./use-loaded";

/** Says which groups stop working when a project is renamed. */
export function RenameNote({ project }: { project: string }) {
	const t = useT();
	const { data } = useLoaded(readServerSettings);
	const access = activeGroups(data?.data.config ?? {});
	if (!access) return null;
	const groups = new Set([
		...(access.standard
			? [
					operatorGroup(project),
					projectUserGroup(project),
					projectViewerGroup(project),
				]
			: []),
		...access.rules
			.filter((rule) => rule.project === project)
			.map((rule) => rule.group),
	]);
	groups.delete(undefined);
	if (!groups.size) return null;
	return (
		<p className="text-[13px] break-words text-muted-foreground">
			{t(
				"These groups lose this project until you rename or change them: {groups}.",
				{ groups: [...groups].join(", ") },
			)}
		</p>
	);
}
