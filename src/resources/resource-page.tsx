// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { CreateLink } from "@/create/link";
import { type CreateKind, useOnCreated } from "@/create/store";
import { useT } from "@/i18n";
import { Blocked } from "@/layout/blocked";
import { ActionMenu, ConfirmDialog, Drawer, Glyph } from "@/layout/controls";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import { DeleteIcon, SearchIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { Group, Groups, Row } from "@/layout/pairs";
import { SelectionAction, SelectionBar } from "@/layout/selection-bar";
import { BusyLabel } from "@/layout/spinner";
import { Empty, LoadError, RefreshButton } from "@/monitoring/panels";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import { useProjectScope } from "../../shared/state/src/index.ts";
import type { Field } from "./details.tsx";
import { Lines, UsedBy } from "./editing/ui.tsx";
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
	blocked = () => undefined,
	missing,
	editor,
	action,
	creates,
	full = false,
	tabs,
	filters,
	empty,
	noun: name,
}: {
	title: string;
	/** Sub-page tabs under the header. */
	tabs?: ReactNode;
	/** A kind filter above the list, with its count. The first option is the opening one. */
	filters?: {
		label: string;
		options: {
			key: string;
			label: string;
			match(row: T): boolean;
			empty?: { title?: string; help?: string };
		}[];
	};
	/** The empty list's own title and one-line help. */
	empty?: { title?: string; help?: string };
	/** What rows are called in search and the empty state; the title by default. */
	noun?: string;
	read(scope: ResourceScope, signal: AbortSignal): Promise<T[]>;
	columns: Column<T>[];
	rowKey(row: T): string;
	rowLabel(row: T): string;
	load?(row: T): number | undefined;
	/** Search parameter that opens one row. */
	param?: string;
	itemId?(row: T): string;
	/** Read-only facts above the editor; none when the editor shows them itself. */
	details(row: T): Field[];
	usedBy?(row: T): string[] | null;
	remove(row: T): Promise<void>;
	/** Why a row cannot be deleted, for one that cannot. */
	blocked?(row: T): string | undefined;
	/** What the window says when the opened item is not in the list. */
	missing?: string;
	/** Everything about the opened row that can be changed, edited in place. */
	editor?(
		row: T,
		context: { refresh(): void; open(id?: string): void },
	): ReactNode;
	/** Header button, for a page without an entry in the New panel. */
	action?(context: { refresh(): void; open(id?: string): void }): ReactNode;
	/** What the New panel offers on an empty list. */
	creates?: CreateKind;
	/** Opens a row on a page of its own, for what a drawer cannot hold. */
	full?: boolean;
}) {
	const t = useT();
	const { data, error, refresh } = useResource(read);
	const { scope } = useProjectScope();
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [confirming, setConfirming] = useState<T[]>();
	const [deleting, setDeleting] = useState(false);
	const [failures, setFailures] = useState<string[]>([]);
	const [view, setView] = useState<string>();
	const activeFilter =
		filters?.options.find((option) => option.key === view) ??
		filters?.options[0];
	const params: Record<string, unknown> = useSearch({ strict: false });
	const { pathname } = useLocation();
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
	const baseRows = data?.filter(
		(row) => !activeFilter || activeFilter.match(row),
	);
	const rows = baseRows?.filter((row) =>
		columns
			.map(({ value }) => value?.(row) ?? "")
			.join(" ")
			.toLowerCase()
			.includes(term),
	);
	const chosen = rows?.filter((row) => selected.has(rowKey(row))) ?? [];
	const targets = chosen.filter((row) => !blocked(row));
	const reasons = new Set(chosen.map(blocked));
	const refusal =
		chosen.length > 0 && !targets.length
			? reasons.size === 1
				? [...reasons][0]
				: t("None of these can be deleted")
			: undefined;
	const noun =
		name ?? (["ISOs", "ACLs"].includes(title) ? title : title.toLowerCase());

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
					{first.cell ? first.cell(row) : (first.value?.(row) ?? t("None"))}
					<Glyph name="open" />
				</button>
			),
		},
		...others,
	];

	const destroy = async (items: T[]) => {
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
	const names = confirming?.map(rowLabel) ?? [];
	const confirmation = confirming && (
		<ConfirmDialog
			key="confirmation"
			title={
				names.length === 1
					? t("Delete {value}?", { value: names[0] })
					: t("Delete {length} items?", { length: names.length })
			}
			submit={t("Delete")}
			onClose={() => setConfirming(undefined)}
			onConfirm={() => destroy(confirming)}
		>
			{names.length > 1 && (
				<ul className="mb-3 max-h-40 overflow-y-auto text-muted-foreground">
					{names.map((name, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: names repeat across projects and never reorder.
						<li key={index} className="break-all">
							{name}
						</li>
					))}
				</ul>
			)}
			<p className="text-muted-foreground">{t("This cannot be undone.")}</p>
		</ConfirmDialog>
	);

	const kept = opened && blocked(opened);
	const remover =
		opened &&
		(kept ? (
			<Blocked reason={kept}>{t("Delete")}</Blocked>
		) : (
			<button
				key={rowKey(opened)}
				type="button"
				disabled={deleting}
				aria-busy={deleting}
				className="control text-destructive! disabled:opacity-50"
				onClick={() => setConfirming([opened])}
			>
				<BusyLabel busy={deleting}>{t("Delete")}</BusyLabel>
			</button>
		));
	const problems = failures.length > 0 && (
		<ul role="alert" className="rounded-xl border px-4 py-3 text-sm">
			{failures.map((failure) => (
				<li key={failure}>{failure}</li>
			))}
		</ul>
	);
	const facts = opened ? details(opened) : [];
	const item = opened ? (
		<div key={rowKey(opened)} className="enter space-y-6">
			{problems}
			{facts.length > 0 && (
				<Groups>
					<Group title={t("Details")}>
						{facts.map(([label, value]) => (
							<Row key={label} label={t(label)}>
								{value || t("None")}
							</Row>
						))}
					</Group>
				</Groups>
			)}
			{editor?.(opened, { refresh, open })}
			<UsedBy paths={usedBy?.(opened)} />
		</div>
	) : error ? null : !data ? (
		<Lines />
	) : (
		// One project's list cannot tell whether the server still has the item.
		<p className="text-muted-foreground">
			{(scope.allProjects && missing && t(missing)) ||
				t("Not found in this project")}
		</p>
	);

	if (full && openId !== undefined)
		return (
			<>
				<PageHeader
					title={opened ? rowLabel(opened) : openId}
					trail={[{ title, to: pathname }]}
					detail
				>
					<RefreshButton onRefresh={refresh} />
					<div className="max-sm:hidden">{remover}</div>
					{/* On a phone the name needs the room. */}
					{opened && (
						<div className="sm:hidden">
							<ActionMenu
								label={t("More actions")}
								entries={[
									{
										label: "Delete",
										icon: DeleteIcon,
										danger: !kept,
										disabled: !!kept || deleting,
										reason: kept,
										onSelect: () => setConfirming([opened]),
									},
								]}
							/>
						</div>
					)}
				</PageHeader>
				<div className="space-y-4 pb-6 text-sm">
					{error && (
						<LoadError message={error} stale={!!data} onRetry={refresh} />
					)}
					{item}
				</div>
				{confirmation}
			</>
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
				{openId === undefined && problems}
				<div className="list-toolbar flex flex-wrap items-center justify-between gap-3">
					{chosen.length > 0 && (
						<SelectionBar
							count={chosen.length}
							onClear={() => setSelected(new Set())}
						>
							{refusal ? (
								<Blocked reason={refusal}>{t("Delete")}</Blocked>
							) : (
								<SelectionAction
									label="Delete"
									danger
									disabled={deleting}
									busy={deleting}
									onClick={() => setConfirming(targets)}
								/>
							)}
						</SelectionBar>
					)}
					<div className="gives-way contents">
						{filters ? (
							<fieldset className="tabs enter min-w-0">
								<legend className="sr-only">{t(filters.label)}</legend>
								{filters.options.map(({ key, label, match }) => {
									const active = activeFilter?.key === key;
									return (
										<button
											key={key}
											type="button"
											aria-pressed={active}
											onClick={() => {
												setView(key);
												setSelected(new Set());
											}}
											className={`tab ${active ? "active" : ""}`}
										>
											{t(label)}
											{data && (
												<span className="ml-1.5 text-muted-foreground tabular-nums">
													{data.filter(match).length}
												</span>
											)}
										</button>
									);
								})}
							</fieldset>
						) : (
							(tabs ?? <span />)
						)}
					</div>
					<div className="flex w-full items-center gap-2 sm:w-auto">
						{creates && (
							<div className="gives-way contents">
								<CreateLink kind={creates} />
							</div>
						)}
						<SearchField
							label={t("Search {noun}", { noun })}
							value={search}
							onChange={setSearch}
						/>
					</div>
				</div>
				{(data || !error) && (
					<DataTable
						label={title}
						loading={!data}
						empty={
							<Empty icon={baseRows?.length ? SearchIcon : undefined}>
								<span className="block font-medium text-foreground">
									{baseRows?.length
										? t("Nothing matches")
										: (activeFilter?.empty?.title ??
											empty?.title ??
											t("No {noun} yet", { noun }))}
								</span>
								{!baseRows?.length &&
									(activeFilter?.empty?.help ?? empty?.help) && (
										<span className="mt-1 block text-[13px]">
											{activeFilter?.empty?.help ?? empty?.help}
										</span>
									)}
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
			<Drawer
				title={opened ? rowLabel(opened) : (openId ?? "")}
				open={openId !== undefined}
				actions={remover}
				onClose={() => open(undefined)}
			>
				<div className="[--surface:var(--popover)]">{item}</div>
			</Drawer>
			{confirmation}
		</>
	);
}
