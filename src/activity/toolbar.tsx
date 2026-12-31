// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { Drawer, Hint, Select, type SelectOption } from "@/layout/controls";
import { SearchField } from "@/layout/data-table";
import { AdvancedIcon, RestoreIcon } from "@/layout/icons";

export interface Filter {
	label: string;
	value: string;
	/** The value that filters nothing. */
	neutral: string;
	options: readonly SelectOption[];
	onChange(value: string): void;
}

/** Says that entries arrive by themselves, and holds them still when pressed. */
function Live({
	connected,
	paused,
	waiting,
	onToggle,
}: {
	connected: boolean;
	paused: boolean;
	/** Entries that arrived while the page was held still. */
	waiting: number;
	onToggle(): void;
}) {
	const t = useT();
	return (
		<Hint text={paused ? "Resume" : "Pause"} side="bottom">
			<button
				type="button"
				aria-pressed={paused}
				aria-label={paused ? t("Resume") : t("Pause")}
				onClick={onToggle}
				className="row inline-flex h-9 shrink-0 items-center gap-2.5 px-3 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground pointer-coarse:h-11"
			>
				<span
					className="live-dot"
					data-live={(connected && !paused) || undefined}
				/>
				{paused
					? waiting
						? t("Paused · {count} new", { count: waiting })
						: t("Paused")
					: connected
						? t("Live")
						: t("Reconnecting")}
			</button>
		</Hint>
	);
}

/** One bar: what to look for, what to show, and whether it moves. */
export function Toolbar({
	search,
	onSearch,
	filters,
	live,
	onHistory,
}: {
	search: string;
	onSearch(value: string): void;
	filters: Filter[];
	live: Parameters<typeof Live>[0];
	onHistory(): void;
}) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const used = filters.filter(({ value, neutral }) => value !== neutral).length;
	const select = ({ label, value, options, onChange }: Filter): ReactNode => (
		<Select label={label} value={value} options={options} onChange={onChange} />
	);
	return (
		<div className="@container">
			<div className="flex items-center gap-2">
				<div className="min-w-0 flex-1 sm:flex-none">
					<SearchField
						label={t("Search activity")}
						value={search}
						onChange={onSearch}
					/>
				</div>
				{filters.map((filter) => (
					<div key={filter.label} className="hidden w-40 @4xl:block">
						{select(filter)}
					</div>
				))}
				<button
					type="button"
					aria-label={t("Filters")}
					onClick={() => setOpen(true)}
					className="control relative size-9 shrink-0 justify-center rounded-xl! border-input! px-0! pointer-coarse:size-11 @4xl:hidden"
				>
					<AdvancedIcon className="size-[18px] text-muted-foreground" />
					{used > 0 && <span className="filter-count">{used}</span>}
				</button>
				<div className="ml-auto flex items-center gap-1 max-sm:hidden">
					<Live {...live} />
					<Hint text="History and logs" side="bottom">
						<button
							type="button"
							aria-label={t("History and logs")}
							onClick={onHistory}
							className="icon-button pointer-coarse:size-11"
						>
							<RestoreIcon className="size-[18px]" />
						</button>
					</Hint>
				</div>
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
					<div className="-mx-3 flex items-center justify-between border-t pt-3 sm:hidden">
						<Live {...live} />
						<button
							type="button"
							onClick={() => {
								setOpen(false);
								onHistory();
							}}
							className="row inline-flex h-9 items-center gap-2 px-3 text-sm pointer-coarse:h-11"
						>
							<RestoreIcon className="size-[18px] text-muted-foreground" />
							{t("History and logs")}
						</button>
					</div>
				</div>
			</Drawer>
		</div>
	);
}
