// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { translate, useT } from "@/i18n";
import { DrawerForm, Failure, Field, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Checkbox, Drawer, Glyph } from "@/layout/controls";
import { type Column, DataTable } from "@/layout/data-table";
import { useReadOnly } from "@/layout/read-only";
import type { Removal } from "@/layout/removal";
import { Empty } from "@/monitoring/panels";
import { useKeys } from "@/resources/editing/keys.ts";
import { ConfigEditor } from "@/resources/editing/parts.tsx";
import { builtIn, inUse } from "@/resources/kept.ts";
import {
	createGroup,
	type Group,
	type Member,
	putGroup,
	readGroup,
	renameGroup,
} from "./api.ts";

const columns = (
	onOpen: ((target: GroupTarget) => void) | undefined,
): Column<Group>[] => [
	{
		key: "name",
		label: "Name",
		value: (group) => group.name,
		cell: (group) =>
			onOpen ? (
				<button
					type="button"
					className="item-link"
					onClick={() => onOpen({ group })}
				>
					{group.name}
					<Glyph name="open" />
				</button>
			) : (
				group.name
			),
	},
	{
		key: "members",
		label: "Members",
		clip: true,
		card: "line",
		value: (group) => group.members?.join(", ") || undefined,
	},
	{
		key: "description",
		label: "Description",
		priority: 2,
		clip: true,
		value: (group) => group.description || undefined,
	},
];

/** Incus only deletes a group without members that nothing uses. */
export const keptGroup = (group: Group) =>
	builtIn(group.name) ??
	(group.members?.length
		? translate("Take its members out first")
		: inUse(group.used_by));

export type GroupTarget = { group?: Group };

export function Groups({
	groups,
	loading,
	removal,
	onOpen,
}: {
	groups: Group[];
	loading: boolean;
	removal: Removal;
	onOpen(target: GroupTarget): void;
}) {
	const t = useT();
	const readOnly = useReadOnly();
	return (
		<DataTable
			label={t("Cluster groups")}
			empty={<Empty>{t("No group yet")}</Empty>}
			loading={loading}
			rows={groups}
			columns={columns(readOnly ? undefined : onOpen)}
			rowKey={(group) => group.name}
			rowLabel={(group) => group.name}
			selected={removal.selected}
			onSelect={readOnly ? undefined : removal.onSelect}
		/>
	);
}

export function GroupDialog({
	target: { group },
	members,
	onClose,
	onDone,
}: {
	target: GroupTarget;
	members: Member[];
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	// Kept from the opening, so a background read cannot reset the form.
	const [initial] = useState(group);
	const loaded = useLoad(`group:${initial?.name ?? ""}`, (signal) =>
		initial ? readGroup(initial.name, signal) : Promise.resolve(undefined),
	);
	if (initial && !loaded.data)
		return (
			<Drawer
				title={t("Edit {name}", { name: initial.name })}
				open
				onClose={onClose}
			>
				{loaded.error ? <Failure>{loaded.error}</Failure> : <Lines />}
			</Drawer>
		);
	const source = loaded.data ?? initial;
	return (
		<GroupForm
			key={source?.name}
			source={source}
			members={members}
			onClose={onClose}
			onDone={onDone}
		/>
	);
}

function GroupForm({
	source,
	members,
	onClose,
	onDone,
}: {
	source?: Group;
	members: Member[];
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const keys = useKeys("cluster_group");
	const [config, setConfig] = useState<Record<string, string>>(
		source?.config ?? {},
	);
	return (
		<DrawerForm
			title={
				source
					? t("Edit {name}", { name: source.name })
					: t("New cluster group")
			}
			submit={source ? t("Save") : t("Create")}
			whenChanged={!!source}
			onClose={onClose}
			onSubmit={async (data) => {
				const next = {
					name: String(data.get("name")).trim(),
					description: String(data.get("description")),
					members: data.getAll("member").map(String),
					config,
				};
				if (!next.name) throw new Error(t("Name is required."));
				if (source) {
					// Incus ignores such a removal without a word.
					const last = members.find(
						({ server_name, groups }) =>
							source.members?.includes(server_name) &&
							!next.members.includes(server_name) &&
							groups?.length === 1,
					);
					if (last)
						throw new Error(
							t("{name} needs at least one group.", {
								name: last.server_name,
							}),
						);
					await putGroup(source.name, {
						description: next.description,
						members: next.members,
						config: next.config,
					});
					if (next.name !== source.name)
						await renameGroup(source.name, next.name);
				} else await createGroup(next);
				onDone();
			}}
		>
			<Field label={t("Name")}>
				<input
					name="name"
					required
					defaultValue={source?.name}
					className="input"
				/>
			</Field>
			<Field label={t("Description")}>
				<input
					name="description"
					defaultValue={source?.description}
					className="input"
				/>
			</Field>
			<fieldset>
				<legend className="mb-1 text-[13px] text-muted-foreground">
					{t("Members")}
				</legend>
				<div className="flex flex-wrap gap-x-4 gap-y-2">
					{members.map(({ server_name: name }) => (
						<Checkbox
							key={name}
							name="member"
							label={name}
							value={name}
							defaultChecked={source?.members?.includes(name)}
						/>
					))}
				</div>
			</fieldset>
			<ConfigEditor value={config} keys={keys} onChange={setConfig} />
		</DrawerForm>
	);
}
