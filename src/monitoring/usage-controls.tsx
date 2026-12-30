// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { Hint } from "@/layout/controls";
import { ChartIcon, ClockChartIcon } from "@/layout/icons";
import { usePreference } from "@/layout/preferences";
import { timeRanges } from "./usage-bars.tsx";

/** How one page shows its usage: over which time, and as charts or as clocks. */
export function useUsageView(page: "overview" | "instance") {
	const [label, setLabel] = usePreference(
		`${page}.range`,
		timeRanges[0].label,
		timeRanges.map(
			(option) => option.label,
		) as (typeof timeRanges)[number]["label"][],
	);
	const [view, setView] = usePreference(`${page}.view`, "charts", [
		"charts",
		"clock",
	]);
	return {
		range: timeRanges.find((option) => option.label === label) ?? timeRanges[0],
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
				className="icon-button size-8! pointer-coarse:size-11!"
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
	const { range, setRange, clock, setClock } = useUsageView(page);
	return (
		<fieldset className={`flex justify-end gap-1 ${className}`}>
			<legend className="sr-only">{t("Time range")}</legend>
			{timeRanges.map((option) => (
				<button
					key={option.label}
					type="button"
					aria-label={t(option.title)}
					aria-pressed={option === range}
					onClick={() => {
						setRange(option.label);
						onChange?.();
					}}
					className="row h-8 px-3 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground pointer-coarse:h-11"
				>
					{option.label}
				</button>
			))}
			<ViewButton
				label={clock ? t("Show as charts") : t("Show as a clock")}
				icon={clock ? ChartIcon : ClockChartIcon}
				onClick={() => {
					setClock(!clock);
					onChange?.();
				}}
			/>
		</fieldset>
	);
}
