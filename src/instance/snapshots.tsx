// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { AddButton, Checkbox, Select } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import {
	DeleteIcon,
	ExpiryIcon,
	RenameIcon,
	RestoreIcon,
	SnapshotsIcon,
} from "@/layout/icons";
import { formatDate, instancePath, json, list, run } from "./api.ts";
import { useInstance } from "./context.ts";
import { ListTab } from "./table.tsx";
import { Dialog, Field, IconAction } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Snapshot {
	name: string;
	created_at: string;
	expires_at: string;
	stateful: boolean;
}

type Open =
	| { kind: "create" }
	| { kind: "restore" | "rename" | "expiry" | "delete"; snapshot: Snapshot };

const columns: Column<Snapshot>[] = [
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
		key: "stateful",
		label: "Memory state",
		value: ({ stateful }) => (stateful ? "Saved" : "–"),
	},
];

const NEVER = "0001-01-01T00:00:00Z";
const DAY = 86_400_000;
const lifetimes = [
	["1 day", DAY],
	["1 week", 7 * DAY],
	["1 month", 30 * DAY],
	["3 months", 91 * DAY],
	["1 year", 365 * DAY],
] as const;

/** The Incus date for a chosen lifetime, counted from now, or for a written date. */
export const fromInput = (value: FormDataEntryValue | null) => {
	const chosen = String(value ?? "");
	const lifetime = lifetimes.find(([label]) => label === chosen);
	if (lifetime) return new Date(Date.now() + lifetime[1]).toISOString();
	return chosen ? new Date(chosen).toISOString() : NEVER;
};

/** A date input value, in local time, for an Incus date. */
export const toLocalInput = (value: string | undefined) => {
	if (!value || value.startsWith("0001")) return "";
	const date = new Date(value);
	return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
		.toISOString()
		.slice(0, 16);
};

export function Expiry({ value }: { value?: string }) {
	const current = value && !value.startsWith("0001") ? value : "";
	return (
		<div>
			<span className="mb-1 block text-[13px] text-muted-foreground">
				Expires
			</span>
			<Select
				label="Expires"
				placeholder="Never"
				name="expires"
				defaultValue={current}
				options={[
					...(current ? [{ value: current, label: formatDate(current) }] : []),
					{ value: "", label: "Never" },
					...lifetimes.map(([label]) => ({
						value: label,
						label: `In ${label}`,
					})),
				]}
			/>
		</div>
	);
}

export function InstanceSnapshots() {
	const { instance, refresh: refreshInstance } = useInstance();
	const path = instancePath(instance, "/snapshots?recursion=1");
	const { data, error, refresh } = useLoad(
		path,
		(signal) => list<Snapshot>(path, signal),
		10_000,
	);
	const [open, setOpen] = useState<Open>();
	const one = (snapshot: Snapshot) =>
		instancePath(instance, `/snapshots/${encodeURIComponent(snapshot.name)}`);
	const done = async (work: Promise<void>) => {
		await work;
		refresh();
		refreshInstance();
	};
	const close = () => setOpen(undefined);

	return (
		<>
			<ListTab
				label="Snapshots"
				emptyIcon={SnapshotsIcon}
				rows={data}
				error={error}
				columns={columns}
				rowKey={(snapshot) => snapshot.name}
				toolbar={
					<AddButton onClick={() => setOpen({ kind: "create" })}>
						Snapshot
					</AddButton>
				}
				actions={(snapshot) => (
					<div className="flex justify-end">
						{(
							[
								["restore", "Restore", RestoreIcon],
								["rename", "Rename", RenameIcon],
								["expiry", "Change expiry", ExpiryIcon],
								["delete", "Delete", DeleteIcon],
							] as const
						).map(([kind, label, icon]) => (
							<IconAction
								key={kind}
								label={label}
								icon={icon}
								danger={kind === "delete"}
								onClick={() => setOpen({ kind, snapshot })}
							/>
						))}
					</div>
				)}
			/>
			{open?.kind === "create" && (
				<Dialog
					title="New snapshot"
					submit="Create"
					onClose={close}
					onSubmit={(form) =>
						done(
							run(
								instancePath(instance, "/snapshots"),
								json("POST", {
									name: String(form.get("name")),
									stateful: !!form.get("stateful"),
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
					{instance.status === "Running" &&
						instance.type === "virtual-machine" && (
							<Checkbox name="stateful" label="Include memory state" />
						)}
				</Dialog>
			)}
			{open?.kind === "restore" && (
				<Dialog
					title={`Restore ${open.snapshot.name}?`}
					submit="Restore"
					danger
					onClose={close}
					onSubmit={() =>
						done(
							run(
								instancePath(instance),
								json("PUT", { restore: open.snapshot.name }),
							),
						)
					}
				>
					<p className="text-muted-foreground">
						Changes made since this snapshot are lost.
					</p>
				</Dialog>
			)}
			{open?.kind === "rename" && (
				<Dialog
					title={`Rename ${open.snapshot.name}`}
					submit="Rename"
					onClose={close}
					onSubmit={(form) =>
						done(
							run(
								one(open.snapshot),
								json("POST", { name: String(form.get("name")) }),
							),
						)
					}
				>
					<Field label="Name">
						<input
							name="name"
							required
							defaultValue={open.snapshot.name}
							className="input"
						/>
					</Field>
				</Dialog>
			)}
			{open?.kind === "expiry" && (
				<Dialog
					title={`Expiry of ${open.snapshot.name}`}
					submit="Save"
					onClose={close}
					onSubmit={(form) =>
						done(
							run(
								one(open.snapshot),
								json("PUT", { expires_at: fromInput(form.get("expires")) }),
							),
						)
					}
				>
					<Expiry value={open.snapshot.expires_at} />
				</Dialog>
			)}
			{open?.kind === "delete" && (
				<Dialog
					title={`Delete ${open.snapshot.name}?`}
					submit="Delete"
					danger
					onClose={close}
					onSubmit={() => done(run(one(open.snapshot), { method: "DELETE" }))}
				/>
			)}
		</>
	);
}
