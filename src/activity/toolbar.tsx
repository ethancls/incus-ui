// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { Drawer, Select, type SelectOption } from "@/layout/controls";
import { SearchField } from "@/layout/data-table";
import { AdvancedIcon } from "@/layout/icons";

export interface Filter {
	label: string;
	value: string;
	/** The value that filters nothing. */
	neutral: string;
	options: readonly SelectOption[];
	onChange(value: string): void;
}

/** What to show at the start of the bar, what to look for at its end. */
export function Toolbar({
	search,
	onSearch,
	filters,
	lost,
}: {
	search: string;
	onSearch(value: string): void;
	filters: Filter[];
	/** The connection that brings new entries dropped. */
	lost: boolean;
}) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const used = filters.filter(({ value, neutral }) => value !== neutral).length;
	const select = ({ label, value, options, onChange }: Filter): ReactNode => (
		<Select label={label} value={value} options={options} onChange={onChange} />
	);
	return (
		<>
			<div className="gives-way contents">
				<div className="flex items-center gap-2">
					{filters.map((filter) => (
						<div key={filter.label} className="hidden w-40 @4xl:block">
							{select(filter)}
						</div>
					))}
					<button
						type="button"
						aria-label={t("Filters")}
						onClick={() => setOpen(true)}
						className="control relative size-9 shrink-0 justify-center px-0! pointer-coarse:size-11 @4xl:hidden"
					>
						<AdvancedIcon className="size-[18px] text-muted-foreground" />
						{used > 0 && <span className="filter-count">{used}</span>}
					</button>
					<output className="flex items-center gap-2 text-[13px] text-muted-foreground">
						{lost && (
							<>
								<span className="lost-dot" />
								{t("Reconnecting")}
							</>
						)}
					</output>
				</div>
			</div>
			<div className="min-w-0 flex-1 sm:flex-none">
				<SearchField
					label={t("Search activity")}
					value={search}
					onChange={onSearch}
				/>
			</div>
			<Drawer
				title="Filters"
				side="bottom"
				open={open}
				onClose={() => setOpen(false)}
			>
				<div className="space-y-4">
					{filters.map((filter) => (
						<div key={filter.label} className="space-y-1.5">
							<p className="text-[13px] leading-5 text-muted-foreground">
								{t(filter.label)}
							</p>
							{select(filter)}
						</div>
					))}
				</div>
			</Drawer>
		</>
	);
}
