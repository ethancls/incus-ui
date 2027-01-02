// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { NameInput } from "@/create/form";
import { nameAfter } from "@/create/random-name";
import { useT } from "@/i18n";
import { AddButton, Checkbox, ConfirmDialog, Glyph } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import {
	DownloadIcon,
	RenameIcon,
	RestoreIcon,
	SnapshotsIcon,
} from "@/layout/icons";
import { useReadOnly } from "@/layout/read-only";
import { type Removal, useRemoval } from "@/layout/removal";
import { handOver, type TaskWords } from "@/layout/task";
import type { Report } from "@/monitoring/api";
import { post } from "@/resources/editing/api";
import {
	Download,
	Expiry,
	expiresAt,
	Facts,
	Field,
	IconAction,
	InlineForm,
	ListTab,
} from "@/resources/editing/ui";
import { formatDate, list } from "./api.ts";
import { DrawerForm } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

export interface SnapshotRow {
	name: string;
	created_at: string;
	expires_at: string;
	stateful?: boolean;
	size?: number;
	description?: string;
}

export interface BackupRow {
	name: string;
	created_at: string;
	expires_at: string;
	instance_only?: boolean;
	volume_only?: boolean;
	optimized_storage?: boolean;
}

function useEntries<T>(url: string, interval?: number) {
	return useLoad(url, (signal) => list<T>(url, signal), interval);
}

/** Names a list that shares its page with another one, and holds what applies to all of it. */
export function SectionHeading({
	title,
	help,
	children,
}: {
	title: string;
	help: string;
	children?: ReactNode;
}) {
	return (
		<div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
			<div className="min-w-0">
				<h2 className="text-sm font-medium">{title}</h2>
				<p className="text-[13px] text-muted-foreground">{help}</p>
			</div>
			{children}
		</div>
	);
}

function EntryList<T>({
	label,
	noun,
	creation,
	rows,
	error,
	refresh,
	onChanged,
	createUrl,
	createFields,
	createBody,
	columns,
	rowKey,
	actions,
	removal,
	empty,
}: {
	label: string;
	noun: string;
	/** What is said while Incus makes a new one. */
	creation: TaskWords;
	rows: T[] | undefined;
	error?: string;
	refresh(): void;
	onChanged?(): void;
	createUrl: string;
	createFields: ReactNode;
	createBody(form: FormData): unknown;
	columns: Column<T>[];
	rowKey(row: T): string;
	actions(row: T): ReactNode;
	removal: Removal;
	empty?: { title: string; help?: string };
}) {
	const t = useT();
	const [creating, setCreating] = useState(false);
	const changed = () => {
		refresh();
		onChanged?.();
	};
	const nounLabel = t(noun);
	const readOnly = useReadOnly();
	return (
		<ListTab<T>
			label={label}
			rows={rows}
			error={error}
			columns={columns}
			rowKey={rowKey}
			actions={readOnly ? undefined : actions}
			removal={readOnly ? undefined : removal}
			empty={readOnly && empty ? { title: empty.title } : empty}
			create={
				readOnly ? undefined : (
					<AddButton onClick={() => setCreating(true)}>{nounLabel}</AddButton>
				)
			}
			form={
				creating ? (
					<InlineForm
						title={t("New {value}", { value: nounLabel.toLowerCase() })}
						submit={t("Create")}
						onClose={() => setCreating(false)}
						onSubmit={async (form) => {
							const body = createBody(form);
							await handOver(
								creation,
								(report) => post(createUrl, body, report),
								changed,
							);
						}}
					>
						{createFields}
					</InlineForm>
				) : undefined
			}
		/>
	);
}

function SnapshotDrawer<T extends SnapshotRow>({
	row,
	rowName,
	extra,
	onClose,
	onSave,
}: {
	row: T;
	rowName(row: T): string;
	extra?(row: T): ReactNode;
	onClose(): void;
	onSave(next: { name: string; expires_at: string }): Promise<unknown>;
}) {
	const t = useT();
	const current = rowName(row);
	const initialExpires = row.expires_at.startsWith("0001")
		? ""
		: row.expires_at;
	const [name, setName] = useState(current);
	const [expires, setExpires] = useState(initialExpires);
	const trimmed = name.trim();
	const renamed = trimmed !== "" && trimmed !== current;
	const expired = expires !== initialExpires;
	const readOnly = useReadOnly();
	const changed = name !== current || expires !== initialExpires;
	return (
		<DrawerForm
			title={current}
			submit={t("Save")}
			dirty={renamed || expired}
			changed={changed}
			submitDisabled={!trimmed}
			onClose={onClose}
			onSubmit={async () => {
				await onSave({
					name: renamed ? trimmed : current,
					expires_at: expired ? expires : row.expires_at,
				});
			}}
		>
			<Facts
				fields={[
					["Created", formatDate(row.created_at)],
					...(readOnly
						? ([["Expires", formatDate(row.expires_at)]] as const)
						: []),
				]}
			/>
			{extra?.(row)}
			{!readOnly && (
				<>
					<Field label={t("Name")}>
						<input
							className="input"
							aria-label={t("Name")}
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</Field>
					<Expiry value={initialExpires} onChange={setExpires} />
				</>
			)}
		</DrawerForm>
	);
}

export function SnapshotList<T extends SnapshotRow>({
	label = "Snapshots",
	noun = "Snapshot",
	heading,
	url,
	interval,
	rowName,
	extraColumns = [],
	extraCreateFields,
	extraCreateBody,
	extra,
	save,
	restore,
	remove,
	restoreNote,
	restoreFields,
	onChanged,
}: {
	label?: string;
	noun?: string;
	/** Shown above the list when the page holds more than one. */
	heading?: ReactNode;
	/** Collection URL with its query string, without recursion. */
	url: string;
	interval?: number;
	rowName(row: T): string;
	extraColumns?: Column<T>[];
	extraCreateFields?: ReactNode;
	extraCreateBody?(form: FormData): Record<string, unknown>;
	extra?(row: T): ReactNode;
	save(row: T, next: { name: string; expires_at: string }): Promise<unknown>;
	restore(row: T, form: FormData, report: Report): Promise<unknown>;
	remove(row: T): Promise<unknown>;
	restoreNote?(row: T): ReactNode;
	/** What to choose before a restore. */
	restoreFields?(row: T): ReactNode;
	onChanged?(): void;
}) {
	const t = useT();
	const listing = `${url}${url.includes("?") ? "&" : "?"}recursion=1`;
	const { data, error, refresh } = useEntries<T>(listing, interval);
	const [opened, setOpened] = useState<T>();
	const [restoring, setRestoring] = useState<T>();
	const changed = () => {
		refresh();
		onChanged?.();
	};
	const removal = useRemoval<T>({
		rows: data,
		rowKey: rowName,
		remove,
		onDone: changed,
	});
	const columns: Column<T>[] = [
		{
			key: "name",
			label: "Name",
			value: rowName,
			cell: (row) => (
				<button
					type="button"
					className="item-link"
					onClick={() => setOpened(row)}
				>
					{rowName(row)}
					<Glyph name="open" />
				</button>
			),
		},
		{
			key: "created",
			label: "Created",
			card: "line",
			value: (row) => row.created_at,
			cell: (row) => formatDate(row.created_at),
		},
		{
			key: "expires",
			label: "Expires",
			card: "line",
			brief: (row) =>
				row.expires_at > "1971"
					? t("Expires {expires}", { expires: formatDate(row.expires_at) })
					: t("Never expires"),
			value: (row) => row.expires_at,
			cell: (row) => formatDate(row.expires_at),
		},
		...extraColumns,
	];
	return (
		<>
			{heading}
			<EntryList<T>
				label={t(label)}
				noun={noun}
				creation={{
					icon: SnapshotsIcon,
					title: t("Creating the snapshot"),
					done: t("Snapshot created"),
					failed: t("Could not create the snapshot"),
				}}
				empty={{
					title: t("No snapshot yet"),
					help: t("Take one to keep this state."),
				}}
				rows={data}
				error={error}
				refresh={refresh}
				onChanged={onChanged}
				createUrl={url}
				createFields={
					<>
						<Field label={t("Name")}>
							<NameInput
								name="name"
								required={false}
								placeholder={t("Automatic")}
								make={nameAfter("snapshot")}
							/>
						</Field>
						<Expiry />
						{extraCreateFields}
					</>
				}
				createBody={(form) => ({
					name: String(form.get("name")),
					expires_at: expiresAt(form),
					...extraCreateBody?.(form),
				})}
				columns={columns}
				rowKey={rowName}
				removal={removal}
				actions={(row) => (
					<>
						<IconAction
							label={t("Restore {snapshot}", { snapshot: rowName(row) })}
							icon={RestoreIcon}
							onClick={() => setRestoring(row)}
						/>
						<IconAction
							label={t("Rename {snapshot}", { snapshot: rowName(row) })}
							icon={RenameIcon}
							onClick={() => setOpened(row)}
						/>
					</>
				)}
			/>
			{opened && (
				<SnapshotDrawer
					key={rowName(opened)}
					row={opened}
					rowName={rowName}
					extra={extra}
					onClose={() => setOpened(undefined)}
					onSave={async (next) => {
						await save(opened, next);
						setOpened(undefined);
						changed();
					}}
				/>
			)}
			{restoring && (
				<ConfirmDialog
					title={t("Restore {snapshot}?", { snapshot: rowName(restoring) })}
					submit={t("Restore")}
					onClose={() => setRestoring(undefined)}
					onConfirm={async (form) => {
						const name = rowName(restoring);
						await handOver(
							{
								icon: RestoreIcon,
								title: t("Restoring {name}", { name }),
								done: t("{name} restored", { name }),
								failed: t("Could not restore {name}", { name }),
								confirm: true,
							},
							(report) => restore(restoring, form, report),
							changed,
						);
					}}
				>
					{restoreNote?.(restoring) ?? (
						<p className="text-muted-foreground">
							{t("Changes made since this snapshot are lost.")}
						</p>
					)}
					{restoreFields?.(restoring)}
				</ConfirmDialog>
			)}
		</>
	);
}

function BackupDrawer<T extends BackupRow>({
	row,
	rowName,
	facts,
	onClose,
	onSave,
}: {
	row: T;
	rowName(row: T): string;
	facts(row: T): ReactNode;
	onClose(): void;
	onSave(next: { name: string }): Promise<unknown>;
}) {
	const t = useT();
	const current = rowName(row);
	const [name, setName] = useState(current);
	const trimmed = name.trim();
	const readOnly = useReadOnly();
	return (
		<DrawerForm
			title={current}
			submit={t("Save")}
			dirty={trimmed !== "" && trimmed !== current}
			changed={name !== current}
			submitDisabled={!trimmed}
			onClose={onClose}
			onSubmit={async () => {
				if (trimmed === "" || trimmed === current) return;
				await onSave({ name: trimmed });
			}}
		>
			{facts(row)}
			{!readOnly && (
				<Field label={t("Name")}>
					<input
						className="input"
						aria-label={t("Name")}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
			)}
		</DrawerForm>
	);
}

export function BackupList<T extends BackupRow>({
	label = "Backups",
	noun = "Backup",
	heading,
	url,
	owner,
	interval,
	rowName,
	exportUrl,
	downloadName,
	contentField,
	facts,
	createFields,
	createBody,
	save,
	remove,
	onChanged,
}: {
	label?: string;
	noun?: string;
	/** Shown above the list when the page holds more than one. */
	heading?: ReactNode;
	url: string;
	owner: string;
	interval?: number;
	rowName(row: T): string;
	exportUrl(row: T): string;
	downloadName(row: T): string;
	/** Adds the content column and the include-snapshots choice for an instance or volume. */
	contentField?: "instance_only" | "volume_only";
	facts(row: T): ReactNode;
	createFields?: ReactNode;
	createBody?(form: FormData): unknown;
	save(row: T, next: { name: string }): Promise<unknown>;
	remove(row: T): Promise<unknown>;
	onChanged?(): void;
}) {
	const t = useT();
	const listing = `${url}${url.includes("?") ? "&" : "?"}recursion=1`;
	const { data, error, refresh } = useEntries<T>(listing, interval);
	const [opened, setOpened] = useState<T>();
	const changed = () => {
		refresh();
		onChanged?.();
	};
	const removal = useRemoval<T>({
		rows: data,
		rowKey: rowName,
		remove,
		onDone: changed,
	});
	const columns: Column<T>[] = [
		{
			key: "name",
			label: "Name",
			value: rowName,
			cell: (row) => (
				<button
					type="button"
					className="item-link"
					onClick={() => setOpened(row)}
				>
					{rowName(row)}
					<Glyph name="open" />
				</button>
			),
		},
		{
			key: "created",
			label: "Created",
			card: "line",
			value: (row) => row.created_at,
			cell: (row) => formatDate(row.created_at),
		},
		{
			key: "expires",
			label: "Expires",
			card: "line",
			brief: (row) =>
				row.expires_at > "1971"
					? t("Expires {expires}", { expires: formatDate(row.expires_at) })
					: t("Never expires"),
			value: (row) => row.expires_at,
			cell: (row) => formatDate(row.expires_at),
		},
		...(contentField
			? ([
					{
						key: "content",
						label: "Content",
						priority: 2,
						value: (row: T) =>
							(row[contentField] as boolean | undefined)
								? contentField === "instance_only"
									? t("Instance only")
									: t("Volume only")
								: t("With snapshots"),
					},
				] as Column<T>[])
			: []),
	];
	const body = (form: FormData) =>
		createBody?.(form) ??
		({
			name: String(form.get("name")),
			expires_at: expiresAt(form),
			...(contentField && { [contentField]: !form.get("snapshots") }),
		} as Record<string, unknown>);
	return (
		<>
			{heading}
			<EntryList<T>
				label={t(label)}
				noun={noun}
				creation={{
					icon: SnapshotsIcon,
					title: t("Creating the backup"),
					done: t("Backup created"),
					failed: t("Could not create the backup"),
				}}
				empty={{
					title: t("No backup yet"),
					help: t("Keep one to restore or move it later."),
				}}
				rows={data}
				error={error}
				refresh={refresh}
				onChanged={onChanged}
				createUrl={url}
				createFields={
					createFields ?? (
						<>
							<Field label={t("Name")}>
								<NameInput
									name="name"
									required={false}
									placeholder={t("Automatic")}
									make={nameAfter(owner)}
								/>
							</Field>
							<Expiry />
							{contentField && (
								<Checkbox
									name="snapshots"
									label={t("Include snapshots")}
									defaultChecked
								/>
							)}
						</>
					)
				}
				createBody={body}
				columns={columns}
				rowKey={rowName}
				removal={removal}
				actions={(row) => (
					<>
						<Download
							label={t("Download {backup}", { backup: rowName(row) })}
							icon={DownloadIcon}
							href={exportUrl(row)}
							name={downloadName(row)}
						/>
						<IconAction
							label={t("Rename {backup}", { backup: rowName(row) })}
							icon={RenameIcon}
							onClick={() => setOpened(row)}
						/>
					</>
				)}
			/>
			{opened && (
				<BackupDrawer
					key={rowName(opened)}
					row={opened}
					rowName={rowName}
					facts={facts}
					onClose={() => setOpened(undefined)}
					onSave={async (next) => {
						await save(opened, next);
						setOpened(undefined);
						changed();
					}}
				/>
			)}
		</>
	);
}

export { rowPathFor };

/** Builds a row URL from a collection URL with a query string. */
function rowPathFor(url: string, segment: string, sub = "") {
	const [base, query] = url.split("?");
	return `${base}/${encodeURIComponent(segment)}${sub}${query ? `?${query}` : ""}`;
}
