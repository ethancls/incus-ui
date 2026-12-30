// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Select } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { readGroups, readMembers, useClustered } from "./api.ts";
import { Labelled } from "./form.tsx";

export const locationColumn = <T,>(): Column<T> => ({
	key: "location",
	label: "Location",
	priority: 2,
	value: (row) => (row as { location?: string }).location,
});

/** Where Incus should put an instance; renders nothing on a single server. */
export function TargetSelect({
	value,
	onChange,
}: {
	value?: string;
	onChange?(value: string): void;
}) {
	const t = useT();
	const clustered = useClustered();
	const [choices, setChoices] = useState<{
		members: string[];
		groups: string[];
	}>({ members: [], groups: [] });
	useEffect(() => {
		if (!clustered) return;
		const abort = new AbortController();
		Promise.all([
			readMembers(abort.signal),
			readGroups(abort.signal).catch(() => []),
		]).then(
			([members, groups]) =>
				setChoices({
					members: members
						.filter((member) => member.status === "Online")
						.map((member) => member.server_name),
					groups: groups.map((group) => group.name),
				}),
			// Automatic placement stays available.
			() => {},
		);
		return () => abort.abort();
	}, [clustered]);
	if (!clustered) return null;
	return (
		<Labelled label={t("Cluster member")}>
			<Select
				label={t("Cluster member")}
				name="target"
				value={value}
				defaultValue={onChange ? undefined : ""}
				onChange={onChange}
				options={[
					{ value: "", label: "Automatic" },
					...choices.members.map((name) => ({ value: name, label: name })),
					...choices.groups.map((name) => ({
						value: `@${name}`,
						label: name,
						detail: "Group",
					})),
				]}
			/>
		</Labelled>
	);
}
