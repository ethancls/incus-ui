// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Field, IconAction } from "@/instance/ui";
import { Checkbox } from "@/layout/controls";
import { type Column, DataTable } from "@/layout/data-table";
import { DeleteIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import {
	createGroup,
	deleteGroup,
	type Group,
	type Member,
	updateGroup,
} from "./api.ts";
import { formatConfig, parseConfig } from "./config.ts";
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
	return (
		<DataTable
			label="Cluster groups"
			empty={<Empty>No group yet</Empty>}
			loading={loading}
			rows={groups}
			columns={columns(onOpen)}
			rowKey={(group) => group.name}
			rowLabel={(group) => group.name}
			actions={(group) => (
				<div className="flex justify-end">
					<IconAction
						label={`Delete ${group.name}`}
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
	// Kept from the opening, so a background read cannot reset the form.
	const [initial] = useState(group);
	if (initial && remove)
		return (
			<Confirm
				title={`Delete ${initial.name}?`}
				submit="Delete"
				danger
				onClose={onClose}
				onSubmit={async () => {
					await deleteGroup(initial.name);
					onDone();
				}}
			/>
		);
	return (
		<DrawerForm
			title={initial ? `Edit ${initial.name}` : "New cluster group"}
			submit={initial ? "Save" : "Create"}
			whenChanged={!!initial}
			onClose={onClose}
			onSubmit={async (data) => {
				const next = {
					name: String(data.get("name")),
					description: String(data.get("description")),
					members: data.getAll("member").map(String),
					config: parseConfig(String(data.get("config"))),
				};
				await (initial
					? updateGroup(initial.name, next)
					: createGroup(next)
				).finally(onDone);
			}}
		>
			<Field label="Name">
				<input
					name="name"
					required
					defaultValue={initial?.name}
					className="input"
				/>
			</Field>
			<Field label="Description">
				<input
					name="description"
					defaultValue={initial?.description}
					className="input"
				/>
			</Field>
			<fieldset>
				<legend className="mb-1 text-[13px] text-muted-foreground">
					Members
				</legend>
				<div className="flex flex-wrap gap-x-4 gap-y-2">
					{members.map(({ server_name: name }) => (
						<Checkbox
							key={name}
							name="member"
							label={name}
							value={name}
							defaultChecked={initial?.members?.includes(name)}
						/>
					))}
				</div>
			</fieldset>
			<Field label="Configuration">
				<textarea
					name="config"
					rows={3}
					defaultValue={formatConfig(initial?.config ?? null)}
					placeholder="user.key=value"
					className="input font-mono"
				/>
			</Field>
		</DrawerForm>
	);
}
