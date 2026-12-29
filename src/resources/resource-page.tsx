// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useOnCreated } from "@/create/store";
import { Dialog } from "@/layout/controls";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import { SearchIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { Empty, LoadError, RefreshButton } from "@/monitoring/panels";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { ConfirmDelete } from "./confirm-delete.tsx";
import { DetailsPanel, type Field } from "./details.tsx";
import { useResource } from "./use-resource.ts";

export function ResourcePage<T>({
	title,
	read,
	columns,
	rowKey,
	rowLabel,
	load,
	param = "item",
	itemId = rowKey,
	details,
	usedBy,
	remove,
	removable = () => true,
	missing,
	editor,
	action,
}: {
	title: string;
	read(scope: ResourceScope, signal: AbortSignal): Promise<T[]>;
	columns: Column<T>[];
	rowKey(row: T): string;
	rowLabel(row: T): string;
	load?(row: T): number | undefined;
	/** Search parameter that opens the details of one row. */
	param?: string;
	itemId?(row: T): string;
	details(row: T): Field[];
	usedBy?(row: T): string[] | null;
	remove(row: T): Promise<void>;
	removable?(row: T): boolean;
	/** What the panel says when the opened item is not in the list. */
	missing?: string;
	/** Editor of the opened row, in its own window. */
	editor?(
		row: T,
		context: { refresh(): void; open(id?: string): void },
	): ReactNode;
	/** Header button, for a page without an entry in the New panel. */
	action?(context: { refresh(): void; open(id?: string): void }): ReactNode;
}) {
	const { data, error, refresh } = useResource(read);
	const { scope } = useProjectScope();
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [confirming, setConfirming] = useState<T[]>();
	const [deleting, setDeleting] = useState(false);
	const [editing, setEditing] = useState(false);
	const [failures, setFailures] = useState<string[]>([]);
	const params: Record<string, unknown> = useSearch({ strict: false });
	const navigate = useNavigate();
	const openId =
		params[param] === undefined ? undefined : String(params[param]);
	const opened = data?.find((row) => itemId(row) === openId);
	const open = (id: string | undefined) =>
		void navigate({
			to: ".",
			search: (id === undefined ? {} : { [param]: id }) as never,
		});
	const term = search.trim().toLowerCase();
	const rows = data?.filter((row) =>
		columns
			.map(({ value }) => value?.(row) ?? "")
			.join(" ")
			.toLowerCase()
			.includes(term),
	);
	const chosen = rows?.filter((row) => selected.has(rowKey(row))) ?? [];
	const targets = chosen.filter(removable);
	const noun = title === "ISOs" ? title : title.toLowerCase();

	const [first, ...others] = columns;
	const linked: Column<T>[] = [
		{
			...first,
			cell: (row) => (
				<button
					type="button"
					onClick={() => open(itemId(row))}
					className="item-link text-left"
				>
					{first.cell ? first.cell(row) : (first.value?.(row) ?? "–")}
				</button>
			),
		},
		...others,
	];

	const destroy = async (items: T[]) => {
		setConfirming(undefined);
		setFailures([]);
		setDeleting(true);
		// One at a time: Incus may refuse an item that another still uses.
		for (const item of items) {
			try {
				await remove(item);
				setSelected((current) => {
					const next = new Set(current);
					next.delete(rowKey(item));
					return next;
				});
				if (itemId(item) === openId) open(undefined);
			} catch (cause) {
				setFailures((current) => [
					...current,
					`${rowLabel(item)}: ${cause instanceof Error ? cause.message : String(cause)}`,
				]);
			}
		}
		setDeleting(false);
		refresh();
	};

	useOnCreated(refresh);
	const confirmation = confirming && (
		<ConfirmDelete
			names={confirming.map(rowLabel)}
			onCancel={() => setConfirming(undefined)}
			onConfirm={() => void destroy(confirming)}
		/>
	);

	return (
		<>
			<PageHeader title={title}>
				<RefreshButton onRefresh={refresh} />
				{action?.({ refresh, open })}
			</PageHeader>
			<div className="space-y-4">
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				{failures.length > 0 && (
					<ul role="alert" className="rounded-xl border px-4 py-3 text-sm">
						{failures.map((failure) => (
							<li key={failure}>{failure}</li>
						))}
					</ul>
				)}
				<div className="flex flex-wrap items-center justify-between gap-3">
					{chosen.length > 0 ? (
						<div className="flex items-center gap-1 text-sm">
							<span className="mr-2 tabular-nums">
								{chosen.length} selected
							</span>
							<button
								type="button"
								disabled={!targets.length || deleting}
								onClick={() => setConfirming(targets)}
								className="row h-9 px-3 text-destructive disabled:opacity-40"
							>
								{deleting ? "Deleting" : "Delete"}
							</button>
							<button
								type="button"
								onClick={() => setSelected(new Set())}
								className="row h-9 px-3 text-muted-foreground"
							>
								Clear
							</button>
						</div>
					) : (
						<span />
					)}
					<SearchField
						label={`Search ${noun}`}
						value={search}
						onChange={setSearch}
					/>
				</div>
				{(data || !error) && (
					<DataTable
						label={title}
						loading={!data}
						empty={
							<Empty icon={data?.length ? SearchIcon : undefined}>
								{data?.length ? "Nothing matches" : `No ${noun} yet`}
							</Empty>
						}
						rows={rows ?? []}
						columns={linked}
						rowKey={rowKey}
						rowLabel={rowLabel}
						selected={selected}
						onSelect={setSelected}
						load={load}
					/>
				)}
			</div>
			<DetailsPanel
				open={openId !== undefined}
				title={opened ? rowLabel(opened) : (openId ?? "")}
				loading={!data && !error}
				// One project's list cannot tell whether the server still has the item.
				missing={scope.allProjects ? missing : undefined}
				fields={opened && details(opened)}
				usedBy={opened && usedBy?.(opened)}
				onClose={() => {
					setEditing(false);
					open(undefined);
				}}
			>
				{opened && editor && (
					<button
						type="button"
						onClick={() => setEditing(true)}
						className="control primary mr-2"
					>
						Edit
					</button>
				)}
				{opened && removable(opened) && (
					<button
						type="button"
						disabled={deleting}
						onClick={() => setConfirming([opened])}
						className="control text-destructive!"
					>
						Delete
					</button>
				)}
				{/* Inside the panel, which would otherwise treat it as an outside press. */}
				{openId !== undefined && confirmation}
				{opened && editor && editing && (
					<Dialog
						title={`Edit ${rowLabel(opened)}`}
						size="large"
						keepOnOutsidePress
						onClose={() => setEditing(false)}
					>
						<div key={rowKey(opened)}>{editor(opened, { refresh, open })}</div>
					</Dialog>
				)}
			</DetailsPanel>
			{openId === undefined && confirmation}
		</>
	);
}
