// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useCallback, useState } from "react";
import { usePast } from "@/activity/past";
import { useT } from "@/i18n";
import { Glyph, Hint } from "@/layout/controls";
import { Ring } from "@/layout/data-table";
import {
	ChartIcon,
	ClockChartIcon,
	ContainersIcon,
	InstancesIcon,
	MachineIcon,
	RingChartIcon,
} from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { usePreference } from "@/layout/preferences";
import { formatBytes, formatPercent, formatRate } from "./format.ts";
import {
	progress,
	QuickActions,
	useInstanceActions,
} from "./instance-actions.tsx";
import {
	instanceKey,
	isRunning,
	type MinuteAverage,
	useMonitor,
} from "./monitor.ts";
import { Empty, LoadError, RefreshButton, statusTone } from "./panels.tsx";
import { Tween, timeRanges, toBars, UsageBars } from "./usage-bars.tsx";
import { TickRing, UsageClocks } from "./usage-clock.tsx";

type Measured = Pick<MinuteAverage, "cpu" | "memory" | "received" | "sent">;

const metrics = [
	{
		key: "cpu",
		color: "var(--chart-lead)",
		binary: false,
		title: "Processor",
		read: ({ cpu }: Measured) => [cpu],
		format: formatPercent,
		minimumTop: 1,
	},
	{
		key: "memory",
		color: "var(--series-2)",
		binary: true,
		title: "Memory",
		read: ({ memory }: Measured) => [memory],
		format: formatBytes,
		minimumTop: 1,
	},
	{
		key: "network",
		color: "var(--positive)",
		binary: true,
		title: "Network",
		read: ({ received, sent }: Measured) => [received, sent],
		format: formatRate,
		minimumTop: 1024,
	},
] as const;

const add = (values: readonly (number | undefined)[]) =>
	values.some((value) => value === undefined)
		? undefined
		: values.reduce<number>((total, value) => total + (value ?? 0), 0);

function Section({
	title,
	to,
	note,
	className = "",
	children,
}: {
	title: string;
	to: string;
	note?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<section aria-label={title} className={`min-w-0 ${className}`}>
			<div className="mb-2 flex min-h-8 items-center justify-between text-sm">
				<h2 className="font-medium">
					<Link to={to} className="item-link">
						{title}
						<Glyph name="open" />
					</Link>
				</h2>
				<span className="text-[13px] text-muted-foreground tabular-nums">
					{note}
				</span>
			</div>
			{children}
		</section>
	);
}

/** Switches a chart to its other form, whose icon it shows. */
function ViewButton({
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

const Lines = () => (
	<div aria-hidden="true" className="space-y-5 py-4">
		<Skeleton className="h-4 w-full" />
		<Skeleton className="h-4 w-4/5" />
		<Skeleton className="h-4 w-3/5" />
	</div>
);

/** Below this width the three charts share one place. */
const WIDE_PX = 960;
/** Clocks hold their reading inside, so three fit sooner. */
const CLOCKS_PX = 700;

export function Overview() {
	const t = useT();
	const { instances, host, pools, history, minutes, error, refresh } =
		useMonitor();
	const [rangeLabel, setRange] = usePreference(
		"overview.range",
		timeRanges[0].label,
		timeRanges.map(
			(option) => option.label,
		) as (typeof timeRanges)[number]["label"][],
	);
	const range =
		timeRanges.find((option) => option.label === rangeLabel) ?? timeRanges[0];
	const [selected, setSelected] = usePreference<
		(typeof metrics)[number]["key"]
	>("overview.metric", "cpu");
	const [view, setView] = usePreference("overview.view", "charts", [
		"charts",
		"clock",
	]);
	const clock = view === "clock";
	const [storageView, setStorageView] = usePreference(
		"overview.storage",
		"bars",
		["bars", "rings"],
	);
	const storageRings = storageView === "rings";
	const [active, setActive] = useState<number>();
	const [room, setRoom] = useState(0);
	const wide = room >= (clock ? CLOCKS_PX : WIDE_PX);
	const measured = useCallback((element: HTMLElement | null) => {
		if (!element) return;
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return;
			setRoom(entry.contentRect.width);
			setActive(undefined);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	const { pending, failures, act } = useInstanceActions(refresh);
	const latest = history.at(-1);
	const notes = {
		cpu: host && t("{total} threads", { total: host.cpu.total }),
		memory: host && t("of {total}", { total: formatBytes(host.memory.total) }),
		network: latest && t("in and out"),
	};
	// Prometheus answers when history is on; otherwise this browser's own averages do.
	const past = usePast(
		range === timeRanges[2] ? "24h" : "1h",
		minutes,
		host?.cpu.total,
	);
	const charts = metrics.map((metric) => {
		const bars = toBars(
			(range === timeRanges[0] ? history : past).map((sample) => ({
				time: sample.time,
				values: metric.read(sample),
			})),
			range,
		);
		return {
			...metric,
			bars,
			value: latest && add(metric.read(latest)),
		};
	});
	const load = (key: string) => {
		const usage = latest?.usage[key];
		return Math.max(usage?.cpuLoad ?? -1, usage?.memoryLoad ?? -1);
	};
	const busiest = [...(instances ?? [])].sort(
		(a, b) => load(instanceKey(b)) - load(instanceKey(a)),
	);
	return (
		<>
			<PageHeader title={t("Overview")}>
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-10 sm:p-2">
				{error && (
					<LoadError message={error} stale={!!latest} onRetry={refresh} />
				)}
				{failures.length > 0 && (
					<div role="alert" className="rounded-xl border px-4 py-3 text-sm">
						{failures.map((failure) => (
							<p key={failure}>{failure}</p>
						))}
					</div>
				)}
				<div ref={measured} className="relative">
					<section
						aria-label={t("Usage")}
						hidden={clock && wide}
						className={`${clock && wide ? "hidden!" : ""} grid grid-cols-3 gap-y-6 ${wide ? "gap-x-10" : "gap-x-4"}`}
					>
						{charts.map(({ key, title, format, value, color }) => {
							const Heading = wide ? "div" : "button";
							return (
								<Heading
									key={key}
									{...(!wide && {
										type: "button",
										"aria-pressed": key === selected,
										onClick: () => setSelected(key),
										style: { color },
									})}
									className={wide ? "min-w-0" : "metric-tab min-w-0"}
								>
									<span className="block text-[13px]">{t(title)}</span>
									<span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
										<span className="text-xl leading-9 font-medium tracking-tight whitespace-nowrap sm:text-[28px]">
											{latest ? (
												<Tween value={value} format={format} />
											) : (
												<Skeleton className="inline-block h-6 w-20" />
											)}
										</span>
										<span className="text-[13px] text-muted-foreground">
											{notes[key]}
										</span>
									</span>
								</Heading>
							);
						})}
						{charts
							.filter(({ key }) => !clock && (wide || key === selected))
							.map(({ key, title, format, ...chart }) => (
								<div
									key={key}
									className={
										wide ? "row-start-2 min-w-0" : "col-span-3 min-w-0"
									}
								>
									<UsageBars
										label={t("{title} history", { title: t(title) })}
										bars={chart.bars}
										color={chart.color}
										minimumTop={chart.minimumTop}
										binary={chart.binary}
										formatScale={format}
										range={range}
										format={(values) =>
											values.length > 1
												? t("{value} in, {value2} out", {
														value: format(values[0]),
														value2: format(values[1]),
													})
												: format(values[0])
										}
										active={active}
										onActive={setActive}
									/>
								</div>
							))}
					</section>
					{clock && (
						<section
							aria-label={t("Usage")}
							className={wide ? undefined : "mt-6"}
						>
							<UsageClocks
								series={charts
									.filter(({ key }) => wide || key === selected)
									.map((chart) => ({ ...chart, note: notes[chart.key] }))}
								range={range}
								active={active}
								onActive={setActive}
							/>
						</section>
					)}
					<fieldset
						className={`flex justify-end gap-1 ${wide ? "absolute -top-1 right-0 z-1" : "mt-3"}`}
					>
						<legend className="sr-only">{t("Time range")}</legend>
						{timeRanges.map((option) => (
							<button
								key={t(option.label)}
								type="button"
								aria-label={t(option.title)}
								aria-pressed={option === range}
								onClick={() => {
									setRange(option.label);
									setActive(undefined);
								}}
								className="row h-8 px-3 text-sm text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground pointer-coarse:h-11"
							>
								{option.label}
							</button>
						))}
						<ViewButton
							label={clock ? t("Show as charts") : t("Show as a clock")}
							icon={clock ? ChartIcon : ClockChartIcon}
							onClick={() => setView(clock ? "charts" : "clock")}
						/>
					</fieldset>
				</div>
				<div className="grid gap-10 lg:grid-cols-3">
					<Section
						title={t("Instances")}
						className="lg:col-span-2"
						to="/instances"
						note={
							instances &&
							t("{length} of {length2} running", {
								length: instances.filter(isRunning).length,
								length2: instances.length,
							})
						}
					>
						{!instances && !error && <Lines />}
						{instances?.length === 0 && (
							<Empty
								icon={InstancesIcon}
								action={
									<Link
										to="/new/$kind"
										params={{ kind: "instance" }}
										className="control"
									>
										{t("New instance")}
									</Link>
								}
							>
								{t("No instances yet")}
							</Empty>
						)}
						{!!instances?.length && (
							<div
								aria-hidden="true"
								className="-mx-1.5 grid grid-cols-[1rem_minmax(0,1fr)_3.75rem_3.75rem_2.25rem] gap-3 px-1.5 pb-1 text-xs text-muted-foreground sm:-mx-3 sm:grid-cols-[1rem_minmax(0,1fr)_4.5rem_4.5rem_2.25rem] sm:px-3"
							>
								<span className="col-start-3 truncate">{t("Processor")}</span>
								<span className="truncate">{t("Memory")}</span>
							</div>
						)}
						<ul className="striped -mx-1.5 sm:-mx-3">
							{busiest.slice(0, 6).map((instance) => {
								const key = instanceKey(instance);
								const usage = latest?.usage[key];
								const Icon =
									instance.type === "container" ? ContainersIcon : MachineIcon;
								return (
									<li
										key={key}
										className="grid h-12 grid-cols-[1rem_minmax(0,1fr)_3.75rem_3.75rem_2.25rem] items-center gap-3 rounded-lg px-1.5 text-sm transition-colors duration-150 sm:grid-cols-[1rem_minmax(0,1fr)_4.5rem_4.5rem_2.25rem] sm:px-3"
									>
										<Icon
											className={`size-4 transition-colors duration-300 ${statusTone(instance.status)}`}
										/>
										<span className="flex min-w-0 items-center gap-2">
											<Link
												to="/instances/$project/$name"
												params={{
													project: instance.project,
													name: instance.name,
												}}
												className="item-link min-w-0"
											>
												<span className="truncate">{instance.name}</span>
											</Link>
											{(pending[key] || !isRunning(instance)) && (
												<span
													aria-live="polite"
													className="text-muted-foreground"
												>
													{pending[key]
														? progress[pending[key]]
														: instance.status}
												</span>
											)}
										</span>
										<Hint text={t("Processor")}>
											<span className="flex items-center">
												<Ring
													label={t("Processor")}
													color="var(--primary)"
													value={isRunning(instance) ? usage?.cpuLoad : 0}
													warming={history.length < 2}
												/>
											</span>
										</Hint>
										<Hint
											text={t("Memory, {memory}", {
												memory: formatBytes(usage?.memory),
											})}
										>
											<span className="flex items-center">
												<Ring
													label={t("Memory")}
													color="var(--series-2)"
													value={isRunning(instance) ? usage?.memoryLoad : 0}
													warming={history.length < 2}
												/>
											</span>
										</Hint>
										<QuickActions
											instance={instance}
											pending={pending[key]}
											onAction={(action) => void act(instance, action)}
										/>
									</li>
								);
							})}
						</ul>
					</Section>
					<Section
						title={t("Storage")}
						to="/storage-pools"
						note={
							<ViewButton
								label={storageRings ? t("Show as bars") : t("Show as a ring")}
								icon={storageRings ? ChartIcon : RingChartIcon}
								onClick={() => setStorageView(storageRings ? "bars" : "rings")}
							/>
						}
					>
						{!pools && !latest && !error && <Lines />}
						<ul
							className={
								storageRings && pools && pools.length > 1
									? "grid grid-cols-2 gap-6 pt-2"
									: "space-y-6 pt-2"
							}
						>
							{pools?.map(({ name, used, total }) => (
								<li key={name} className="min-w-0">
									<div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
										<span className="truncate">{name}</span>
										<span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
											{used === undefined
												? t("None")
												: t("{used} of {total}", {
														used: formatBytes(used),
														total: formatBytes(total),
													})}
										</span>
									</div>
									{storageRings ? (
										<TickRing
											share={
												used !== undefined && total
													? (used / total) * 100
													: undefined
											}
											label={
												used !== undefined && total
													? formatPercent((used / total) * 100)
													: t("None")
											}
											color={
												used !== undefined && total && used / total >= 0.9
													? "var(--destructive)"
													: "var(--series-3)"
											}
										/>
									) : (
										<div
											aria-hidden="true"
											className="tick-gauge"
											data-full={
												used !== undefined && total && used / total >= 0.9
													? ""
													: undefined
											}
											style={
												{
													"--share": `${used !== undefined && total ? (used / total) * 100 : 0}%`,
												} as React.CSSProperties
											}
										/>
									)}
								</li>
							))}
						</ul>
					</Section>
				</div>
			</div>
		</>
	);
}
