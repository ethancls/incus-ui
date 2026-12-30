// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useLongRanges } from "@/activity/past";
import { useT } from "@/i18n";
import { Hint, Segmented, Select } from "@/layout/controls";
import { ChartIcon, ClockChartIcon } from "@/layout/icons";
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
	const long = useLongRanges();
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

/** The time range of the usage charts, and the switch between bars and clocks. */
export function UsageControls({
	page,
	className,
	onChange,
}: {
	page: "overview" | "instance";
	className: string;
	onChange?(): void;
}) {
	const t = useT();
	const { range, long, setRange, clock, setClock } = useUsageView(page);
	return (
		<div
			className={`flex items-center justify-end gap-1 max-sm:w-full ${className}`}
		>
			<Segmented
				label={t("Time range")}
				value={range.label}
				onChange={(label) => {
					setRange(label);
					onChange?.();
				}}
				choices={timeRanges.map(({ label }) => ({ value: label, label }))}
				className="mt-0! w-44 max-sm:flex-1 pointer-coarse:[&_.segmented-item]:h-10"
			/>
			{long.length > 0 && (
				<Select
					label="Longer time range"
					placeholder="More"
					value={long.find((option) => option === range)?.label ?? ""}
					options={long.map(({ label }) => ({ value: label, label }))}
					onChange={(next) => {
						setRange(next as typeof range.label);
						onChange?.();
					}}
					className={`w-auto! border-transparent! bg-transparent! pointer-coarse:h-11! ${long.some((option) => option === range) ? "text-foreground" : "text-muted-foreground"}`}
				/>
			)}
			<ViewButton
				label={clock ? t("Show as charts") : t("Show as a clock")}
				icon={clock ? ChartIcon : ClockChartIcon}
				onClick={() => {
					setClock(!clock);
					onChange?.();
				}}
			/>
		</div>
	);
}
