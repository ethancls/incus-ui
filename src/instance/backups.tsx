// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { AddButton, Checkbox, Hint } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { DeleteIcon, DownloadIcon } from "@/layout/icons";
import { formatDate, instancePath, json, list, run } from "./api.ts";
import { useInstance } from "./context.ts";
import { Expiry, fromInput } from "./snapshots.tsx";
import { ListTab } from "./table.tsx";
import { Dialog, Field, IconAction } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Backup {
	name: string;
	created_at: string;
	expires_at: string;
	instance_only: boolean;
}

const columns: Column<Backup>[] = [
	{ key: "name", label: "Name", value: ({ name }) => name },
	{
		key: "created",
		label: "Created",
		value: ({ created_at }) => created_at,
		cell: ({ created_at }) => formatDate(created_at),
	},
	{
		key: "expires",
		label: "Expires",
		value: ({ expires_at }) => expires_at,
		cell: ({ expires_at }) => formatDate(expires_at),
	},
	{
		key: "content",
		label: "Content",
		value: ({ instance_only }) =>
			instance_only ? "Instance only" : "With snapshots",
	},
];

export function InstanceBackups() {
	const { instance } = useInstance();
	const path = instancePath(instance, "/backups?recursion=1");
	const { data, error, refresh } = useLoad(
		path,
		(signal) => list<Backup>(path, signal),
		10_000,
	);
	const [open, setOpen] = useState<"create" | Backup>();
	const one = (backup: Backup, sub = "") =>
		instancePath(instance, `/backups/${encodeURIComponent(backup.name)}${sub}`);
	const done = async (work: Promise<void>) => {
		await work;
		refresh();
	};
	const close = () => setOpen(undefined);

	return (
		<>
			<ListTab
				label="Backups"
				emptyIcon={DownloadIcon}
				rows={data}
				error={error}
				columns={columns}
				rowKey={(backup) => backup.name}
				toolbar={
					<AddButton onClick={() => setOpen("create")}>Backup</AddButton>
				}
				actions={(backup) => (
					<div className="flex justify-end">
						<Hint text="Download">
							<a
								className="icon-button pointer-coarse:size-11"
								aria-label={`Download ${backup.name}`}
								href={one(backup, "/export")}
								download={`${instance.name}-${backup.name}.tar.gz`}
							>
								<DownloadIcon className="size-4" />
							</a>
						</Hint>
						<IconAction
							label="Delete"
							icon={DeleteIcon}
							danger
							onClick={() => setOpen(backup)}
						/>
					</div>
				)}
			/>
			{open === "create" && (
				<Dialog
					title="New backup"
					submit="Create"
					onClose={close}
					onSubmit={(form) =>
						done(
							run(
								instancePath(instance, "/backups"),
								json("POST", {
									name: String(form.get("name")),
									instance_only: !form.get("snapshots"),
									...(form.get("expires") && {
										expires_at: fromInput(form.get("expires")),
									}),
								}),
							),
						)
					}
				>
					<Field label="Name">
						<input name="name" placeholder="Automatic" className="input" />
					</Field>
					<Expiry />
					<Checkbox name="snapshots" label="Include snapshots" defaultChecked />
				</Dialog>
			)}
			{open && open !== "create" && (
				<Dialog
					title={`Delete ${open.name}?`}
					submit="Delete"
					danger
					onClose={close}
					onSubmit={() => done(run(one(open), { method: "DELETE" }))}
				/>
			)}
		</>
	);
}
