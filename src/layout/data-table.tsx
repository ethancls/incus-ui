// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import {
	Fragment,
	type ReactNode,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { formatNumber, useT } from "@/i18n";
import { ActionMenu, Checkbox, Glyph } from "./controls";
import { SearchIcon } from "./icons";
import { SearchKey, useSearchKey } from "./shortcut";

export interface Column<T> {
	key: string;
	label: string;
	/** Value used for sorting; a column without one cannot be sorted. */
	value?(row: T): string | number | undefined;
	/** Defaults to the value. */
	cell?(row: T): ReactNode;
	align?: "right";
	/** What leaves first when the table runs out of width: 3, then 2. Others stay. */
	priority?: 2 | 3;
	/** Cuts free text, such as a description, instead of widening the table. */
	clip?: boolean;
	/** Where the value goes on a card: beside the title or on the line under it. */
	card?: "side" | "line";
	/** What a card shows, when the cell is too rich for it. */
	brief?(row: T): ReactNode;
}

/** Under this width in pixels, rows become cards. */
const CARDS_UNDER = 640;

/** Follows the width of the list itself, which a sidebar or a drawer changes too. */
function useCards() {
	const box = useRef<HTMLDivElement>(null);
	const [cards, setCards] = useState(false);
	useLayoutEffect(() => {
		const element = box.current;
		if (!element) return;
		// The margin keeps a scrollbar that comes and goes from flipping the layout.
		const measure = () => {
			const width = element.clientWidth;
			setCards(
				(current) => width > 0 && width < CARDS_UNDER + (current ? 24 : 0),
			);
		};
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return { box, cards };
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
	const { box, cards } = useCards();
	const [picking, setPicking] = useState(false);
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
	const toggleAll =
		selected && onSelect
			? () => {
					const next = new Set(selected);
					for (const key of keys)
						if (all) next.delete(key);
						else next.add(key);
					onSelect(next);
				}
			: undefined;
	const toggle = (key: string) => {
		const next = new Set(selected);
		if (!next.delete(key)) next.add(key);
		onSelect?.(next);
	};
	const render = (column: Column<T>, row: T) =>
		column.cell ? column.cell(row) : (column.value?.(row) ?? t("None"));

	if (cards) {
		const [title, ...others] = columns;
		const sides = others.filter(({ card }) => card === "side");
		const lines = others.filter(({ card }) => card === "line");
		const sortable = columns.filter(({ value }) => value);
		const choosing = !!toggleAll && (picking || count > 0);
		const sorting = columns.find(({ key }) => key === sort?.key);
		// A card has no column names, so a missing value is left out.
		const known = (column: Column<T>, row: T) =>
			!column.value || ![undefined, ""].includes(column.value(row) as string);
		const brief = (column: Column<T>, row: T) =>
			column.brief ? column.brief(row) : render(column, row);
		return (
			<div ref={box} className="data-box">
				{(rows.length > 1 || (toggleAll && rows.length > 0)) && (
					<div className="card-tools">
						{choosing ? (
							<Checkbox
								label="Select all"
								checked={all}
								mixed={count > 0 && !all}
								onChange={toggleAll}
							/>
						) : (
							rows.length > 1 && (
								<ActionMenu
									label={
										sorting ? `${t("Sort")}: ${t(sorting.label)}` : t("Sort")
									}
									align="start"
									entries={sortable.map(({ key, label: name }) => ({
										label: name,
										onSelect: () => press(key),
									}))}
									trigger={
										<button type="button" className="card-tool">
											{sorting ? t(sorting.label) : t("Sort")}
											<Glyph
												name={
													!sorting
														? "down"
														: sort?.descending
															? "falling"
															: "up"
												}
											/>
										</button>
									}
								/>
							)
						)}
						{toggleAll && (
							<button
								type="button"
								className="card-tool ml-auto"
								onClick={() => {
									setPicking(!choosing);
									if (choosing) onSelect?.(new Set());
								}}
							>
								{choosing ? t("Done") : t("Select")}
							</button>
						)}
					</div>
				)}
				{loading && (
					<div aria-busy="true" className="space-y-2">
						{["w-28", "w-36", "w-24", "w-32"].map((width) => (
							<div key={width} className="row-card h-20 justify-center">
								<Skeleton className={`h-3.5 ${width}`} />
								<Skeleton className="mt-3 h-3 w-44" />
							</div>
						))}
					</div>
				)}
				{rows.length > 0 && (
					<ul aria-label={t(label)} className="space-y-2">
						{ordered.map((row) => {
							const key = rowKey(row);
							const checked = !!selected?.has(key);
							const facts = lines.filter((column) => known(column, row));
							return (
								<li
									key={key}
									data-selected={checked ? "" : undefined}
									style={
										{ "--strain": strain(load?.(row)) } as React.CSSProperties
									}
									className="row-card"
								>
									<div className="flex items-center gap-3">
										{choosing && (
											<Checkbox
												hideLabel
												label={t("Select {name}", { name: rowLabel(row) })}
												checked={checked}
												onChange={() => toggle(key)}
											/>
										)}
										<div className="row-card-title">{render(title, row)}</div>
										{sides
											.filter((column) => known(column, row))
											.map((column) => (
												<div key={column.key} className="row-card-side">
													{brief(column, row)}
												</div>
											))}
									</div>
									{(facts.length > 0 || actions) && (
										<div className="flex items-center gap-3">
											<div className="row-card-line">
												{facts.map((column, index) => (
													<Fragment key={column.key}>
														{index > 0 && <span aria-hidden="true">·</span>}
														<span className="min-w-0">
															<span className="sr-only">
																{t(column.label)}{" "}
															</span>
															{brief(column, row)}
														</span>
													</Fragment>
												))}
											</div>
											{actions && (
												<div className="-mr-2 flex shrink-0 justify-end">
													{actions(row)}
												</div>
											)}
										</div>
									)}
								</li>
							);
						})}
					</ul>
				)}
				{isEmpty && empty}
			</div>
		);
	}

	return (
		<div ref={box} className="data-box">
			<table
				aria-label={t(label)}
				aria-busy={loading}
				data-reveal={reveal ? "" : undefined}
				className="data-table"
			>
				{!isEmpty && (
					<thead>
						<tr>
							{selected && onSelect && (
								<th scope="col" className={`w-8 ${isEmpty ? "invisible" : ""}`}>
									<Checkbox
										hideLabel
										label={t("Select all")}
										checked={all}
										mixed={count > 0 && !all}
										onChange={toggleAll}
									/>
								</th>
							)}
							{columns.map(
								({ key, label: name, value, align, priority }, index) => {
									const active = sort?.key === key ? sort : undefined;
									return (
										<th
											key={key}
											scope="col"
											data-align={align}
											data-priority={priority}
											data-lead={index ? undefined : ""}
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
								},
							)}
							{actions && (
								<th scope="col">
									<span className="sr-only">{t("Actions")}</span>
								</th>
							)}
						</tr>
					</thead>
				)}
				<tbody>
					{loading &&
						["w-28", "w-36", "w-24", "w-32", "w-20"].map((width) => (
							<tr key={width}>
								{selected && onSelect && (
									<td>
										<Skeleton className="size-4 rounded" />
									</td>
								)}
								{columns.map(({ key, align, priority }, index) => (
									<td key={key} data-align={align} data-priority={priority}>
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
											onChange={() => toggle(key)}
										/>
									</td>
								)}
								{columns.map((column, index) => (
									<td
										key={column.key}
										data-align={column.align}
										data-priority={column.priority}
										data-lead={index ? undefined : ""}
									>
										{column.clip ? (
											<span
												className="block max-w-64 truncate"
												title={String(column.value?.(row) ?? "")}
											>
												{render(column, row)}
											</span>
										) : (
											render(column, row)
										)}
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
		return warming ? <Skeleton className="h-3.5 w-12" /> : t("None");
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
	placeholder,
	className = "sm:w-56",
}: {
	label: string;
	value: string;
	onChange(value: string): void;
	placeholder?: string;
	className?: string;
}) {
	const t = useT();
	const input = useSearchKey();
	return (
		<label
			className={`control search-box w-full min-w-0 cursor-text! pointer-coarse:h-11 ${className}`}
		>
			<SearchIcon className="size-4 shrink-0 text-muted-foreground" />
			<input
				ref={input}
				type="search"
				autoComplete="off"
				spellCheck={false}
				aria-label={label}
				aria-keyshortcuts="/"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => {
					// Enter would submit the form around the field.
					if (event.key === "Enter") event.preventDefault();
					if (event.key !== "Escape") return;
					if (value) onChange("");
					else event.currentTarget.blur();
				}}
				placeholder={placeholder ?? t("Search")}
				className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
			/>
			{!value && <SearchKey />}
		</label>
	);
}
