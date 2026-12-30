// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { NameInput } from "@/create/form";
import { archiveName, nameAfter } from "@/create/random-name";
import { translate, useT } from "@/i18n";
import {
	Checkbox,
	ConfirmDialog,
	Drawer,
	Hint,
	Select,
	type SelectOption,
} from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { DeleteIcon, DownloadIcon, UploadIcon } from "@/layout/icons";
import { BusyLabel } from "@/layout/spinner";
import { request } from "@/monitoring/api";
import { formatDate, instancePath, json, list, run } from "./api.ts";
import { useInstance } from "./context.ts";
import { fromInput } from "./snapshots.tsx";
import { ListTab } from "./table.tsx";
import { Failure, Field, IconAction, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Backup {
	name: string;
	created_at: string;
	expires_at: string;
	instance_only: boolean;
	optimized_storage?: boolean;
}

const expiryOptions: SelectOption[] = [
	{ value: "", label: "Never" },
	{ value: "1 day", label: "In 1 day" },
	{ value: "1 week", label: "In 1 week" },
	{ value: "1 month", label: "In 1 month" },
	{ value: "3 months", label: "In 3 months" },
	{ value: "1 year", label: "In 1 year" },
];

const columns = (onOpen: (backup: Backup) => void): Column<Backup>[] => [
	{
		key: "name",
		label: "Name",
		value: ({ name }) => name,
		cell: (backup) => (
			<button
				type="button"
				className="item-link"
				onClick={() => onOpen(backup)}
			>
				{backup.name}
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
		key: "content",
		label: "Content",
		value: ({ instance_only }) =>
			instance_only ? translate("Instance only") : translate("With snapshots"),
	},
];

function CreateBackup({ onDone }: { onDone(): void }) {
	const t = useT();
	const { instance } = useInstance();
	const [name, setName] = useState("");
	const [expires, setExpires] = useState("");
	const [snapshots, setSnapshots] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<form
			aria-label={t("New backup")}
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
			<div className="w-full sm:w-72">
				<NameInput
					aria-label={t("Backup name")}
					placeholder={t("Backup name")}
					make={nameAfter(instance.name)}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</div>
			<Select
				label={t("Expires")}
				value={expires}
				onChange={setExpires}
				options={expiryOptions.map((option) =>
					option.value ? option : { ...option, label: "Never expires" },
				)}
				className="w-44!"
			/>
			<Checkbox
				label={t("Include snapshots")}
				checked={snapshots}
				onChange={setSnapshots}
			/>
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

function BackupDrawer({
	backup,
	onClose,
	onDone,
}: {
	backup: Backup;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const { instance } = useInstance();
	const url = instancePath(
		instance,
		`/backups/${encodeURIComponent(backup.name)}`,
	);
	const detail = useLoad(url, async (signal) => {
		const { metadata } = await request<Backup>(url, { signal });
		return metadata;
	});
	const current = { ...backup, ...detail.data };
	const [name, setName] = useState(backup.name);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const next = name.trim();
	const renamed = next !== "" && next !== backup.name;
	const persist = async () => {
		if (!renamed) return;
		setBusy(true);
		setError(undefined);
		try {
			await run(url, json("POST", { name: next }));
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
			title={backup.name}
			open
			onClose={onClose}
			dirty={name !== backup.name}
			onSave={renamed ? persist : undefined}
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
					<div>
						<dt className="text-[13px] text-muted-foreground">
							{t("Expires")}
						</dt>
						<dd className="mt-0.5 tabular-nums">
							{formatDate(current.expires_at)}
						</dd>
					</div>
					<div>
						<dt className="text-[13px] text-muted-foreground">
							{t("Content")}
						</dt>
						<dd className="mt-0.5">
							{current.instance_only ? t("Instance only") : t("With snapshots")}
						</dd>
					</div>
					<div>
						<dt className="text-[13px] text-muted-foreground">{t("Format")}</dt>
						<dd className="mt-0.5">
							{current.optimized_storage
								? t("Pool-optimized")
								: t("Plain tarball")}
						</dd>
					</div>
				</dl>
				<Field label={t("Name")}>
					<input
						className="input"
						aria-label={t("Name")}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
				<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
					{renamed && (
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

export function InstanceBackups() {
	const t = useT();
	const { instance } = useInstance();
	const path = instancePath(instance, "/backups?recursion=1");
	const { data, error, refresh } = useLoad(
		path,
		(signal) => list<Backup>(path, signal),
		10_000,
	);
	const [removing, setRemoving] = useState<Backup>();
	const [opened, setOpened] = useState<Backup>();
	const one = (backup: Backup, sub = "") =>
		instancePath(instance, `/backups/${encodeURIComponent(backup.name)}${sub}`);

	return (
		<>
			<div className="space-y-4">
				<div className="flex flex-wrap items-start gap-2">
					<div className="min-w-0 flex-1">
						<CreateBackup onDone={refresh} />
					</div>
					<Link
						to="/new/$kind"
						params={{ kind: "instance" }}
						search={{ project: instance.project, source: "backup" }}
						className="control shrink-0 gap-1.5"
					>
						<UploadIcon className="size-4" />
						{t("Restore a backup")}
					</Link>
				</div>
				<ListTab
					label={t("Backups")}
					emptyIcon={DownloadIcon}
					rows={data}
					error={error}
					columns={columns(setOpened)}
					rowKey={(backup) => backup.name}
					actions={(backup) => (
						<div className="flex justify-end">
							<Hint text={t("Download")}>
								<a
									className="icon-button pointer-coarse:size-11"
									aria-label={t("Download {name}", { name: backup.name })}
									href={one(backup, "/export")}
									download={`${archiveName(instance.name, backup.name)}.tar.gz`}
								>
									<DownloadIcon className="size-4" />
								</a>
							</Hint>
							<IconAction
								label={t("Delete {name}", { name: backup.name })}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(backup)}
							/>
						</div>
					)}
				/>
			</div>
			{opened && (
				<BackupDrawer
					key={opened.name}
					backup={opened}
					onClose={() => setOpened(undefined)}
					onDone={() => {
						setOpened(undefined);
						refresh();
					}}
				/>
			)}
			{removing && (
				<ConfirmDialog
					title={t("Delete {name}?", { name: removing.name })}
					submit={t("Delete")}
					onClose={() => setRemoving(undefined)}
					onConfirm={async () => {
						await run(one(removing), { method: "DELETE" });
						refresh();
					}}
				/>
			)}
		</>
	);
}
