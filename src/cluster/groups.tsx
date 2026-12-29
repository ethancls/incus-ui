// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Failure, Field, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Checkbox, Drawer } from "@/layout/controls";
import { type Column, DataTable } from "@/layout/data-table";
import { DeleteIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { useKeys } from "@/resources/editing/keys.ts";
import { ConfigEditor } from "@/resources/editing/parts.tsx";
import {
	createGroup,
	deleteGroup,
	type Group,
	type Member,
	patchGroup,
	putGroup,
	readGroup,
	renameGroup,
} from "./api.ts";
import { sameConfig, sameStrings } from "./config.ts";
import { Confirm, DrawerForm } from "./form.tsx";

const columns = (onOpen: (target: GroupTarget) => void): Column<Group>[] => [
	{
		key: "name",
		label: "Name",
		value: (group) => group.name,
		cell: (group) => (
			<button
				type="button"
				className="item-link"
				onClick={() => onOpen({ group })}
			>
				{group.name}
			</button>
		),
	},
	{
		key: "members",
		label: "Members",
		value: (group) => group.members?.join(", ") || undefined,
	},
	{
		key: "description",
		label: "Description",
		value: (group) => group.description || undefined,
	},
];

export type GroupTarget = { group?: Group; remove?: boolean };

export function Groups({
	groups,
	loading,
	onOpen,
}: {
	groups: Group[];
	loading: boolean;
	onOpen(target: GroupTarget): void;
}) {
	const t = useT();
	return (
		<DataTable
			label={t("Cluster groups")}
			empty={<Empty>{t("No group yet")}</Empty>}
			loading={loading}
			rows={groups}
			columns={columns(onOpen)}
			rowKey={(group) => group.name}
			rowLabel={(group) => group.name}
			actions={(group) => (
				<div className="flex justify-end">
					<IconAction
						label={t("Delete {name}", { name: group.name })}
						icon={DeleteIcon}
						danger
						onClick={() => onOpen({ group, remove: true })}
					/>
				</div>
			)}
		/>
	);
}

export function GroupDialog({
	target: { group, remove },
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
		initial && !remove
			? readGroup(initial.name, signal)
			: Promise.resolve(undefined),
	);
	if (initial && remove)
		return (
			<Confirm
				title={t("Delete {name}?", { name: initial.name })}
				submit={t("Delete")}
				danger
				onClose={onClose}
				onSubmit={async () => {
					await deleteGroup(initial.name);
					onDone();
				}}
			/>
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
	const source = loaded.data?.data ?? initial;
	const etag = loaded.data?.etag ?? "";
	return (
		<GroupForm
			key={source?.name}
			source={source}
			etag={etag}
			members={members}
			onClose={onClose}
			onDone={onDone}
		/>
	);
}

function GroupForm({
	source,
	etag,
	members,
	onClose,
	onDone,
}: {
	source?: Group;
	etag: string;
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
					if (next.name !== source.name) {
						await putGroup(
							source.name,
							{
								description: next.description,
								members: next.members,
								config: next.config,
							},
							etag,
						);
						await renameGroup(source.name, next.name);
					} else {
						const change: Partial<
							Pick<Group, "description" | "members" | "config">
						> = {};
						if (next.description !== source.description)
							change.description = next.description;
						if (!sameStrings(next.members, source.members ?? []))
							change.members = next.members;
						if (!sameConfig(next.config, source.config ?? {}))
							change.config = next.config;
						if (Object.keys(change).length)
							await patchGroup(source.name, change, etag);
					}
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
