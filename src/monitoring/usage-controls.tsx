// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { HISTORY_NAME } from "@/activity/history-api";
import { useLongRanges } from "@/activity/past";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { Hint, Segmented, Select } from "@/layout/controls";
import { ChartIcon, ClockChartIcon, PeriodIcon } from "@/layout/icons";
import { usePreference } from "@/layout/preferences";
import { longRanges, timeRanges } from "./usage-bars.tsx";

const ranges = [...timeRanges, ...longRanges];

/** How one page shows its usage: over which time, and as charts or as clocks. */
export function useUsageView(page: "overview" | "instance") {
	const [label, setLabel] = usePreference(
		`${page}.range`,
		timeRanges[0].label,
		ranges.map((option) => option.label) as (typeof ranges)[number]["label"][],
	);
	const kept = useLongRanges();
	// What is kept is read from files that not every role opens.
	const reads = useCan()("instance.files", "default", HISTORY_NAME);
	const long = kept && (reads ? kept : []);
	const range = ranges.find((option) => option.label === label);
	const forgotten =
		long && !timeRanges.some((option) => option === range)
			? !long.some((option) => option === range)
			: false;
	const [view, setView] = usePreference(`${page}.view`, "charts", [
		"charts",
		"clock",
	]);
	return {
		/** Choices of several days, empty without a stored history. */
		long: long ?? [],
		// Once history is off, a day is the most this browser remembers.
		range: forgotten ? timeRanges[2] : (range ?? timeRanges[0]),
		setRange: setLabel,
		clock: view === "clock",
		setClock: (clock: boolean) => setView(clock ? "clock" : "charts"),
	};
}

/** Switches a chart to its other form, whose icon it shows. */
export function ViewButton({
	label,
	icon: ViewIcon,
	onClick,
}: {
	label: string;
	icon: typeof ChartIcon;
	onClick(): void;
}) {
	return (
		<Hint text={label}>
			<button
				type="button"
				aria-label={label}
				onClick={onClick}
				className="icon-button size-9! pointer-coarse:size-11!"
			>
				<ViewIcon className="size-[18px]" />
			</button>
		</Hint>
	);
}

/** One menu for the time range, and beside it bars or clocks. */
export function UsageControls({
	page,
	className = "",
	onChange,
}: {
	page: "overview" | "instance";
	className?: string;
	onChange?(): void;
}) {
	const t = useT();
	const { range, long, setRange, clock, setClock } = useUsageView(page);
	return (
		<div className={`flex items-center gap-2 ${className}`}>
			<Select
				label="Time range"
				icon={PeriodIcon}
				value={range.label}
				options={[...timeRanges, ...long].map(({ label, title }) => ({
					value: label,
					label: title,
					short: label,
				}))}
				onChange={(next) => {
					setRange(next as typeof range.label);
					onChange?.();
				}}
				className="w-auto! gap-2"
			/>
			<Segmented
				label={t("Chart type")}
				value={clock ? "clock" : "charts"}
				onChange={(view) => {
					setClock(view === "clock");
					onChange?.();
				}}
				choices={[
					{ value: "charts", label: t("Show as charts"), icon: ChartIcon },
					{ value: "clock", label: t("Show as a clock"), icon: ClockChartIcon },
				]}
				className="mt-0! w-[4.75rem] shrink-0 pointer-coarse:w-24 pointer-coarse:[&_.segmented-item]:h-10"
			/>
		</div>
	);
}
