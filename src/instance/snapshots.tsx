// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { NameInput } from "@/create/form";
import { nameAfter } from "@/create/random-name";
import { translate, useT } from "@/i18n";
import {
	Checkbox,
	ConfirmDialog,
	Drawer,
	Select,
	type SelectOption,
} from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { DeleteIcon, RestoreIcon, SnapshotsIcon } from "@/layout/icons";
import { BusyLabel } from "@/layout/spinner";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import {
	formatDate,
	instancePath,
	json,
	list,
	readDefinition,
	run,
} from "./api.ts";
import { useInstance } from "./context.ts";
import { ListTab } from "./table.tsx";
import { Failure, Field, IconAction, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Snapshot {
	name: string;
	created_at: string;
	expires_at: string;
	stateful: boolean;
	size?: number;
	description?: string;
}

const NEVER = "0001-01-01T00:00:00Z";
const DAY = 86_400_000;
const lifetimes = [
	["1 day", DAY],
	["1 week", 7 * DAY],
	["1 month", 30 * DAY],
	["3 months", 91 * DAY],
	["1 year", 365 * DAY],
] as const;

const lifetimeOptions: SelectOption[] = [
	{ value: "", label: "Never" },
	...lifetimes.map(([label]) => ({
		value: label,
		label: translate("In {label}", { label: label }),
	})),
];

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
	const t = useT();
	const current = value && !value.startsWith("0001") ? value : "";
	return (
		<div>
			<span className="mb-1 block text-[13px] text-muted-foreground">
				{t("Expires")}
			</span>
			<Select
				label={t("Expires")}
				placeholder={t("Never")}
				name="expires"
				defaultValue={current}
				options={[
					...(current ? [{ value: current, label: formatDate(current) }] : []),
					...lifetimeOptions,
				]}
			/>
		</div>
	);
}

function CreateSnapshot({ onDone }: { onDone(): void }) {
	const t = useT();
	const { instance } = useInstance();
	const [name, setName] = useState("");
	const [expires, setExpires] = useState("");
	const [stateful, setStateful] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<form
			aria-label={t("New snapshot")}
			className="flex flex-wrap items-center gap-2"
			onSubmit={async (event) => {
				event.preventDefault();
				if (!name.trim()) return;
				setBusy(true);
				setError(undefined);
				try {
					await run(
						instancePath(instance, "/snapshots"),
						json("POST", {
							name: name.trim(),
							stateful,
							...(expires && { expires_at: fromInput(expires) }),
						}),
					);
					setName("");
					setExpires("");
					setStateful(false);
					onDone();
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : String(cause));
				}
				setBusy(false);
			}}
		>
			<div className="w-full sm:w-72">
				<NameInput
					aria-label={t("Snapshot name")}
					placeholder={t("Snapshot name")}
					make={nameAfter(instance.name)}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</div>
			<Select
				label={t("Expires")}
				value={expires}
				onChange={setExpires}
				options={lifetimeOptions.map((option) =>
					option.value ? option : { ...option, label: "Never expires" },
				)}
				className="w-44!"
			/>
			{instance.status === "Running" && instance.type === "virtual-machine" && (
				<Checkbox
					label={t("Include memory state")}
					checked={stateful}
					onChange={setStateful}
				/>
			)}
			<button
				type="submit"
				disabled={busy || !name.trim()}
				aria-busy={busy}
				className="control primary ml-auto disabled:opacity-40"
			>
				<BusyLabel busy={busy}>{t("Create")}</BusyLabel>
			</button>
			{error && (
				<p role="alert" className="w-full break-words text-sm text-destructive">
					{error}
				</p>
			)}
		</form>
	);
}

function SnapshotDrawer({
	snapshot,
	onClose,
	onDone,
}: {
	snapshot: Snapshot;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const { instance } = useInstance();
	const [name, setName] = useState(snapshot.name);
	const initialExpires = snapshot.expires_at.startsWith("0001")
		? ""
		: snapshot.expires_at;
	const [expires, setExpires] = useState(initialExpires);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const renamed = name.trim() !== "" && name.trim() !== snapshot.name;
	const expired = expires !== initialExpires;
	const changed = name !== snapshot.name || expired;
	const one = (target: string) =>
		instancePath(instance, `/snapshots/${encodeURIComponent(target)}`);
	const detail = useLoad(one(snapshot.name), async (signal) => {
		const { metadata } = await request<Snapshot>(one(snapshot.name), {
			signal,
		});
		return metadata;
	});
	const current = { ...snapshot, ...detail.data };
	const persist = async () => {
		if (!renamed && !expired) return;
		setBusy(true);
		setError(undefined);
		try {
			let target = snapshot.name;
			if (renamed) {
				target = name.trim();
				await run(one(snapshot.name), json("POST", { name: target }));
			}
			if (expired)
				await run(
					one(target),
					json(renamed ? "PUT" : "PATCH", {
						expires_at: fromInput(expires),
					}),
				);
			onDone();
		} catch (cause) {
			const reason = cause instanceof Error ? cause.message : String(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
	};
	return (
		<Drawer
			title={snapshot.name}
			open
			onClose={onClose}
			dirty={changed}
			onSave={renamed || expired ? persist : undefined}
		>
			<form
				className="flex min-h-full flex-col gap-4 text-sm"
				onSubmit={async (event) => {
					event.preventDefault();
					try {
						await persist();
					} catch {
						// The message stays beside the form and in the leave prompt.
					}
				}}
			>
				{detail.error && <Failure>{detail.error}</Failure>}
				{!detail.data && !detail.error && <Lines />}
				<dl className="space-y-3">
					<div>
						<dt className="text-[13px] text-muted-foreground">
							{t("Created")}
						</dt>
						<dd className="mt-0.5 tabular-nums">
							{formatDate(current.created_at)}
						</dd>
					</div>
					{typeof current.size === "number" && current.size > 0 && (
						<div>
							<dt className="text-[13px] text-muted-foreground">{t("Size")}</dt>
							<dd className="mt-0.5 tabular-nums">
								{formatBytes(current.size)}
							</dd>
						</div>
					)}
					<div>
						<dt className="text-[13px] text-muted-foreground">
							{t("Memory state")}
						</dt>
						<dd className="mt-0.5">
							{current.stateful ? t("Saved") : t("Not saved")}
						</dd>
					</div>
				</dl>
				<Field label={t("Name")}>
					<input
						className="input"
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
				<Field label={t("Expires")}>
					<Select
						label={t("Expires")}
						value={expires}
						onChange={setExpires}
						options={[
							...(expires
								? [{ value: expires, label: formatDate(expires) }]
								: []),
							...lifetimeOptions.filter((option) => option.value !== expires),
						]}
					/>
				</Field>
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
				<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
					{(renamed || expired) && (
						<button
							type="submit"
							disabled={busy}
							aria-busy={busy}
							className="control primary disabled:opacity-50"
						>
							<BusyLabel busy={busy}>{t("Save")}</BusyLabel>
						</button>
					)}
				</div>
			</form>
		</Drawer>
	);
}

function SnapshotScheduleDrawer({
	schedule,
	expiry,
	onClose,
	onDone,
}: {
	schedule: string;
	expiry: string;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const { instance } = useInstance();
	const [nextSchedule, setNextSchedule] = useState(schedule);
	const [nextExpiry, setNextExpiry] = useState(expiry);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const dirty =
		nextSchedule.trim() !== schedule || nextExpiry.trim() !== expiry;
	const persist = async () => {
		if (!dirty) return;
		setBusy(true);
		setError(undefined);
		try {
			const { instance: current, etag } = await readDefinition(instance);
			const config = { ...current.config };
			const nextScheduleValue = nextSchedule.trim();
			const nextExpiryValue = nextExpiry.trim();
			if (nextScheduleValue) config["snapshots.schedule"] = nextScheduleValue;
			else delete config["snapshots.schedule"];
			if (nextExpiryValue) config["snapshots.expiry"] = nextExpiryValue;
			else delete config["snapshots.expiry"];
			await run(instancePath(instance), {
				...json("PUT", {
					architecture: current.architecture,
					description: current.description,
					ephemeral: current.ephemeral,
					stateful: current.stateful,
					profiles: current.profiles,
					config,
					devices: current.devices,
				}),
				headers: { "Content-Type": "application/json", "If-Match": etag },
			});
			onDone();
		} catch (cause) {
			const reason = cause instanceof Error ? cause.message : String(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
	};
	return (
		<Drawer
			title={t("Snapshot schedule")}
			open
			onClose={onClose}
			dirty={dirty}
			onSave={persist}
		>
			<form
				className="flex min-h-full flex-col gap-4 text-sm"
				onSubmit={async (event) => {
					event.preventDefault();
					try {
						await persist();
					} catch {
						// The message stays beside the form.
					}
				}}
			>
				<Field label={t("Snapshot schedule")}>
					<input
						className="input"
						aria-label={t("Snapshot schedule")}
						placeholder="@daily"
						value={nextSchedule}
						onChange={(event) => setNextSchedule(event.target.value)}
					/>
				</Field>
				<Field label={t("Snapshot lifetime")}>
					<input
						className="input"
						aria-label={t("Snapshot lifetime")}
						placeholder="1 week"
						value={nextExpiry}
						onChange={(event) => setNextExpiry(event.target.value)}
					/>
				</Field>
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
				<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
					<button
						type="submit"
						disabled={busy || !dirty}
						aria-busy={busy}
						className="control primary disabled:opacity-50"
					>
						<BusyLabel busy={busy}>{t("Save")}</BusyLabel>
					</button>
				</div>
			</form>
		</Drawer>
	);
}

function SnapshotSchedule() {
	const t = useT();
	const { instance, refresh } = useInstance();
	const schedule = instance.config["snapshots.schedule"] ?? "";
	const expiry = instance.config["snapshots.expiry"] ?? "";
	const [open, setOpen] = useState(false);
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
			<span className="text-muted-foreground">
				{t("Automatic: {value}", { value: schedule || t("Never") })}
			</span>
			{expiry && (
				<span className="text-muted-foreground">
					· {t("Lifetime: {value}", { value: expiry })}
				</span>
			)}
			<button
				type="button"
				className="row h-9 px-2 text-primary"
				onClick={() => setOpen(true)}
			>
				{t("Edit")}
			</button>
			{open && (
				<SnapshotScheduleDrawer
					schedule={schedule}
					expiry={expiry}
					onClose={() => setOpen(false)}
					onDone={() => {
						setOpen(false);
						refresh();
					}}
				/>
			)}
		</div>
	);
}

export function InstanceSnapshots() {
	const t = useT();
	const { instance, refresh: refreshInstance } = useInstance();
	const path = instancePath(instance, "/snapshots?recursion=1");
	const { data, error, refresh } = useLoad(
		path,
		(signal) => list<Snapshot>(path, signal),
		10_000,
	);
	const [confirm, setConfirm] = useState<{
		kind: "restore" | "delete";
		snapshot: Snapshot;
	}>();
	const [opened, setOpened] = useState<Snapshot>();
	const one = (snapshot: Snapshot) =>
		instancePath(instance, `/snapshots/${encodeURIComponent(snapshot.name)}`);
	const done = async (work: Promise<void>) => {
		await work;
		refresh();
		refreshInstance();
	};
	const columns: Column<Snapshot>[] = [
		{
			key: "name",
			label: "Name",
			value: ({ name }) => name,
			cell: (snapshot) => (
				<button
					type="button"
					className="item-link"
					onClick={() => setOpened(snapshot)}
				>
					{snapshot.name}
				</button>
			),
		},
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
			label: t("Memory state"),
			value: ({ stateful }) => (stateful ? t("Saved") : "-"),
		},
	];

	return (
		<>
			<div className="space-y-4">
				<SnapshotSchedule />
				<CreateSnapshot
					onDone={() => {
						refresh();
						refreshInstance();
					}}
				/>
				<ListTab
					label={t("Snapshots")}
					emptyIcon={SnapshotsIcon}
					rows={data}
					error={error}
					columns={columns}
					rowKey={(snapshot) => snapshot.name}
					actions={(snapshot) => (
						<div className="flex justify-end">
							<IconAction
								label={t("Restore {name}", { name: snapshot.name })}
								icon={RestoreIcon}
								onClick={() => setConfirm({ kind: "restore", snapshot })}
							/>
							<IconAction
								label={t("Delete {name}", { name: snapshot.name })}
								icon={DeleteIcon}
								danger
								onClick={() => setConfirm({ kind: "delete", snapshot })}
							/>
						</div>
					)}
				/>
			</div>
			{opened && (
				<SnapshotDrawer
					key={opened.name}
					snapshot={opened}
					onClose={() => setOpened(undefined)}
					onDone={() => {
						setOpened(undefined);
						refresh();
						refreshInstance();
					}}
				/>
			)}
			{confirm && (
				<ConfirmDialog
					title={
						confirm.kind === "restore"
							? t("Restore {name}?", { name: confirm.snapshot.name })
							: t("Delete {name}?", { name: confirm.snapshot.name })
					}
					submit={confirm.kind === "restore" ? "Restore" : "Delete"}
					onClose={() => setConfirm(undefined)}
					onConfirm={() =>
						done(
							confirm.kind === "restore"
								? run(
										instancePath(instance),
										json("PUT", { restore: confirm.snapshot.name }),
									)
								: run(one(confirm.snapshot), { method: "DELETE" }),
						)
					}
				>
					{confirm.kind === "restore" && (
						<p className="text-muted-foreground">
							{t("Changes made since this snapshot are lost.")}
						</p>
					)}
				</ConfirmDialog>
			)}
		</>
	);
}
