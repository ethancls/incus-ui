// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { type ReactNode, useRef, useState } from "react";
import { formatNumber, useT } from "@/i18n";
import { Checkbox, Glyph } from "./controls";
import { SearchIcon } from "./icons";
import { useShortcut } from "./shortcut";

export interface Column<T> {
	key: string;
	label: string;
	/** Value used for sorting; a column without one cannot be sorted. */
	value?(row: T): string | number | undefined;
	/** Defaults to the value. */
	cell?(row: T): ReactNode;
	align?: "right";
}

type Sort = { key: string; descending: boolean };

function compare(
	a: string | number | undefined,
	b: string | number | undefined,
	descending: boolean,
): number {
	// Missing values stay last in both directions.
	if (a === undefined || b === undefined)
		return Number(a === undefined) - Number(b === undefined);
	const order =
		typeof a === "number" && typeof b === "number"
			? a - b
			: String(a).localeCompare(String(b), undefined, { numeric: true });
	return descending ? -order : order;
}

/** Load is shown only once it is worth noticing, and is strongest at 100. */
const strain = (load: number | undefined) =>
	Math.min(1, Math.max(0, ((load ?? 0) - 60) / 40));

export function DataTable<T>({
	label,
	rows,
	columns,
	rowKey,
	rowLabel,
	selected,
	onSelect,
	actions,
	load,
	loading = false,
	empty,
	reveal = false,
}: {
	label: string;
	rows: T[];
	columns: Column<T>[];
	rowKey(row: T): string;
	rowLabel(row: T): string;
	selected?: ReadonlySet<string>;
	onSelect?(next: Set<string>): void;
	actions?(row: T): ReactNode;
	/** From 0 to 100; a loaded row turns orange towards the right. */
	load?(row: T): number | undefined;
	/** Shows placeholder rows until the first answer. */
	loading?: boolean;
	/** Shown under the column names when there is no row. */
	empty?: ReactNode;
	/** Row actions show on hover or focus; always on touch screens. */
	reveal?: boolean;
}) {
	const t = useT();
	const [sort, setSort] = useState<Sort>();
	const sorted = columns.find(({ key }) => key === sort?.key)?.value;
	const ordered =
		sort && sorted
			? [...rows].sort((a, b) => compare(sorted(a), sorted(b), sort.descending))
			: rows;
	const keys = rows.map(rowKey);
	const count = keys.filter((key) => selected?.has(key)).length;
	const all = count > 0 && count === keys.length;
	const press = (key: string) =>
		setSort((current) =>
			current?.key !== key
				? { key, descending: false }
				: current.descending
					? undefined
					: { key, descending: true },
		);
	const isEmpty = !loading && !rows.length && !!empty;
	return (
		<div className="relative overflow-x-auto">
			<table
				aria-label={t(label)}
				aria-busy={loading}
				data-reveal={reveal ? "" : undefined}
				className="data-table"
			>
				<thead>
					<tr>
						{selected && onSelect && (
							<th scope="col" className={`w-8 ${isEmpty ? "invisible" : ""}`}>
								<Checkbox
									hideLabel
									label={t("Select all")}
									checked={all}
									mixed={count > 0 && !all}
									onChange={() => {
										const next = new Set(selected);
										for (const key of keys)
											if (all) next.delete(key);
											else next.add(key);
										onSelect(next);
									}}
								/>
							</th>
						)}
						{columns.map(({ key, label: name, value, align }) => {
							const active = sort?.key === key ? sort : undefined;
							return (
								<th
									key={key}
									scope="col"
									data-align={align}
									aria-sort={
										active
											? active.descending
												? "descending"
												: "ascending"
											: undefined
									}
								>
									{value ? (
										<button
											type="button"
											onClick={() => press(key)}
											data-active={active ? "" : undefined}
											className="sort-button"
										>
											{t(name)}
											<Glyph name={active?.descending ? "falling" : "up"} />
										</button>
									) : (
										t(name)
									)}
								</th>
							);
						})}
						{actions && (
							<th scope="col">
								<span className="sr-only">{t("Actions")}</span>
							</th>
						)}
					</tr>
				</thead>
				<tbody>
					{loading &&
						["w-28", "w-36", "w-24", "w-32", "w-20"].map((width) => (
							<tr key={width}>
								{selected && onSelect && (
									<td>
										<Skeleton className="size-4 rounded" />
									</td>
								)}
								{columns.map(({ key, align }, index) => (
									<td key={key} data-align={align}>
										<Skeleton
											className={`inline-block h-3.5 align-middle ${index ? "w-16" : width}`}
										/>
									</td>
								))}
								{actions && <td />}
							</tr>
						))}
					{ordered.map((row) => {
						const key = rowKey(row);
						const checked = !!selected?.has(key);
						return (
							<tr
								key={key}
								data-selected={checked ? "" : undefined}
								style={
									{ "--strain": strain(load?.(row)) } as React.CSSProperties
								}
							>
								{selected && onSelect && (
									<td>
										<Checkbox
											hideLabel
											label={t("Select {name}", { name: rowLabel(row) })}
											checked={checked}
											onChange={() => {
												const next = new Set(selected);
												if (!next.delete(key)) next.add(key);
												onSelect(next);
											}}
										/>
									</td>
								)}
								{columns.map(({ key: column, value, cell, align }) => (
									<td key={column} data-align={align}>
										{cell ? cell(row) : (value?.(row) ?? t("None"))}
									</td>
								))}
								{actions && (
									<td data-align="right" data-actions="">
										{actions(row)}
									</td>
								)}
							</tr>
						);
					})}
				</tbody>
			</table>
			{isEmpty && <div className="sticky left-0">{empty}</div>}
		</div>
	);
}

/** A percentage from 0 to 100 as a disc that fills clockwise. */
export function Ring({
	value,
	label,
	color = "var(--primary)",
	warming = false,
}: {
	value: number | undefined;
	/** The first measure is on its way, so nothing is known yet. */
	warming?: boolean;
	label: string;
	color?: string;
}) {
	const t = useT();
	if (value === undefined)
		return warming ? <Skeleton className="h-3.5 w-12" /> : t("Unknown");
	const share = Math.min(100, Math.max(0, value));
	const percent = formatNumber(share / 100, {
		style: "percent",
		maximumFractionDigits: share < 9.95 ? 1 : 0,
	});
	return (
		<span
			role="img"
			aria-label={`${t(label)} ${percent}`}
			className="inline-flex items-center gap-2 tabular-nums"
		>
			<span
				className="ring-gauge"
				style={
					{ "--share": `${share}%`, "--series": color } as React.CSSProperties
				}
			/>
			{percent}
		</span>
	);
}

export function SearchField({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange(value: string): void;
}) {
	const t = useT();
	const input = useRef<HTMLInputElement>(null);
	useShortcut("/", () => input.current?.focus());
	return (
		<label className="control w-full min-w-0 cursor-text! sm:w-56 pointer-coarse:h-11">
			<SearchIcon className="size-4 shrink-0 text-muted-foreground" />
			<input
				ref={input}
				type="search"
				aria-label={label}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => {
					if (event.key !== "Escape") return;
					if (value) onChange("");
					else event.currentTarget.blur();
				}}
				placeholder={t("Search")}
				className="peer min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
			/>
			<kbd className="hidden rounded border px-1.5 font-sans text-[11px] text-muted-foreground peer-focus:hidden sm:block">
				/
			</kbd>
		</label>
	);
}
