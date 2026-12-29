// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Checkbox, Hint, Select, type SelectOption } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { DeleteIcon, DownloadIcon } from "@/layout/icons";
import { formatDate, instancePath, json, list, run } from "./api.ts";
import { useInstance } from "./context.ts";
import { fromInput } from "./snapshots.tsx";
import { ListTab } from "./table.tsx";
import { Dialog, IconAction } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Backup {
	name: string;
	created_at: string;
	expires_at: string;
	instance_only: boolean;
}

const expiryOptions: SelectOption[] = [
	{ value: "", label: "Never" },
	{ value: "1 day", label: "In 1 day" },
	{ value: "1 week", label: "In 1 week" },
	{ value: "1 month", label: "In 1 month" },
	{ value: "3 months", label: "In 3 months" },
	{ value: "1 year", label: "In 1 year" },
];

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

function CreateBackup({ onDone }: { onDone(): void }) {
	const { instance } = useInstance();
	const [name, setName] = useState("");
	const [expires, setExpires] = useState("");
	const [snapshots, setSnapshots] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<form
			aria-label="New backup"
			className="flex flex-wrap items-center gap-2"
			onSubmit={async (event) => {
				event.preventDefault();
				if (!name.trim()) return;
				setBusy(true);
				setError(undefined);
				try {
					await run(
						instancePath(instance, "/backups"),
						json("POST", {
							name: name.trim(),
							instance_only: !snapshots,
							...(expires && { expires_at: fromInput(expires) }),
						}),
					);
					setName("");
					setExpires("");
					setSnapshots(true);
					onDone();
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : String(cause));
				}
				setBusy(false);
			}}
		>
			<input
				aria-label="Backup name"
				placeholder="Backup name"
				className="input w-48!"
				value={name}
				onChange={(event) => setName(event.target.value)}
			/>
			<Select
				label="Expires"
				value={expires}
				onChange={setExpires}
				options={expiryOptions}
				className="w-36!"
			/>
			<Checkbox
				label="Include snapshots"
				checked={snapshots}
				onChange={setSnapshots}
			/>
			<button
				type="submit"
				disabled={busy || !name.trim()}
				className="control primary ml-auto disabled:opacity-40"
			>
				<span className={busy ? "animate-pulse" : ""}>Create</span>
			</button>
			{error && (
				<p role="alert" className="w-full break-words text-sm text-destructive">
					{error}
				</p>
			)}
		</form>
	);
}

export function InstanceBackups() {
	const { instance } = useInstance();
	const path = instancePath(instance, "/backups?recursion=1");
	const { data, error, refresh } = useLoad(
		path,
		(signal) => list<Backup>(path, signal),
		10_000,
	);
	const [removing, setRemoving] = useState<Backup>();
	const one = (backup: Backup, sub = "") =>
		instancePath(instance, `/backups/${encodeURIComponent(backup.name)}${sub}`);

	return (
		<>
			<div className="space-y-4">
				<CreateBackup onDone={refresh} />
				<ListTab
					label="Backups"
					emptyIcon={DownloadIcon}
					rows={data}
					error={error}
					columns={columns}
					rowKey={(backup) => backup.name}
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
								label={`Delete ${backup.name}`}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(backup)}
							/>
						</div>
					)}
				/>
			</div>
			{removing && (
				<Dialog
					title={`Delete ${removing.name}?`}
					submit="Delete"
					danger
					onClose={() => setRemoving(undefined)}
					onSubmit={async () => {
						await run(one(removing), { method: "DELETE" });
						refresh();
					}}
				/>
			)}
		</>
	);
}
