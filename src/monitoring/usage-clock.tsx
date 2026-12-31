// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import type { PointerEvent } from "react";
import { useT } from "@/i18n";
import {
	type Bar,
	ceiling,
	formatSlot,
	sum,
	type TimeRange,
	Tween,
} from "./usage-bars.tsx";

export interface ClockSeries {
	key: string;
	title: string;
	color: string;
	text?: string;
	bars: (Bar | undefined)[];
	value: number | undefined;
	/** False when no value will come, as for a stopped instance. */
	pending?: boolean;
	note?: string;
	minimumTop: number;
	binary: boolean;
	format(value: number | undefined): string;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Inner radius and height of the bars. */
const INNER = 128;
const HEIGHT = 44;
const CENTER = 200;
const CORNER = 2.5;

/** Milliseconds since local midnight, so hours fall where a clock has them. */
const localTime = (time: number) =>
	time - new Date(time).getTimezoneOffset() * MINUTE;

/** The figures around the dial, with their place in one turn. */
function dial(span: number, end: number) {
	const hours = span > 60 * MINUTE;
	const days = span / DAY;
	const step =
		days > 1
			? (days > 7 ? 5 : 1) * DAY
			: hours
				? 180 * MINUTE
				: span > 5 * MINUTE
					? 5 * MINUTE
					: MINUTE;
	return Array.from({ length: span / step }, (_, index) => {
		const at = index * step;
		// The last time the hand passed here.
		const passed = end - ((((end - at) % span) + span) % span);
		const figure = Math.floor(passed / (hours ? 60 * MINUTE : MINUTE));
		return {
			turn: at / span,
			label:
				days > 1
					? String(new Date(passed).getUTCDate())
					: String(figure % (hours ? 24 : 60)).padStart(2, "0"),
		};
	});
}

const TICKS = Array.from({ length: 48 }, (_, index) => index);

/** One share of a whole, as separate bars around a ring. */
export function TickRing({
	share,
	label,
	color,
}: {
	share: number | undefined;
	label: string;
	color: string;
}) {
	const value = Math.min(100, Math.max(0, share ?? 0));
	return (
		<div className="relative mx-auto aspect-square w-full max-w-44">
			<svg viewBox="0 0 200 200" aria-hidden="true" className="size-full">
				{TICKS.map((index) => (
					<rect
						key={index}
						x={97}
						y={3}
						width={6}
						height={26}
						rx={2.5}
						transform={`rotate(${((index + 0.5) / TICKS.length) * 360} 100 100)`}
						// Anything in use lights at least one bar.
						fill={(index / TICKS.length) * 100 < value ? color : "var(--track)"}
						className="transition-[fill] duration-300"
					/>
				))}
			</svg>
			<span className="absolute inset-0 grid place-items-center text-xl font-medium tracking-tight tabular-nums">
				{label}
			</span>
		</div>
	);
}

const point = (turn: number, radius: number) => {
	const angle = (turn - 0.25) * 2 * Math.PI;
	return [
		CENTER + radius * Math.cos(angle),
		CENTER + radius * Math.sin(angle),
	] as const;
};

/** One metric around a clock face: one turn is the whole range, its reading sits inside. */
function Clock({
	metric,
	range,
	active,
	onActive,
	named,
}: {
	metric: ClockSeries;
	range: TimeRange;
	active?: number;
	onActive(index: number | undefined): void;
	/** Whether the face carries the name and current value itself. */
	named: boolean;
}) {
	const t = useT();
	const {
		title,
		color,
		text,
		bars,
		value,
		pending = true,
		note,
		format,
		minimumTop,
		binary,
	} = metric;
	const waiting = pending && !bars.some(Boolean);
	const { width, count } = range;
	const span = width * count;
	const known = bars.findIndex((bar) => bar);
	const first =
		known < 0
			? Math.floor(Date.now() / width - count + 1) * width
			: (bars[known]?.time ?? 0) - known * width;
	const end = localTime(first + span);
	const start = (((end % span) + span) % span) / span;
	const top = ceiling(Math.max(minimumTop, ...bars.map(sum)), binary);
	const thickness = ((2 * Math.PI * INNER) / count) * 0.58;
	const inspected = active === undefined ? undefined : bars[active];
	const time = formatSlot(first + (active ?? count - 1) * width, width);

	const inspect = (event: PointerEvent<SVGSVGElement>) => {
		const box = event.currentTarget.getBoundingClientRect();
		const x = event.clientX - box.left - box.width / 2;
		const y = event.clientY - box.top - box.height / 2;
		const radius = (Math.hypot(x, y) / box.width) * 2 * CENTER;
		if (radius < INNER - 8 || radius > INNER + HEIGHT + 8)
			return onActive(undefined);
		const turn = Math.atan2(y, x) / (2 * Math.PI) + 0.25 - start;
		const index = Math.floor((turn - Math.floor(turn)) * count);
		onActive(bars[index] ? index : undefined);
	};
	return (
		<div className="mx-auto w-full max-w-(--clock,17rem) min-w-0 text-center">
			<div className="relative aspect-square w-full">
				<svg
					viewBox="0 0 400 400"
					role="img"
					aria-label={t("{title} history", { title: t(title) })}
					aria-busy={waiting}
					data-waiting={waiting ? "" : undefined}
					className="usage-clock size-full"
					onPointerMove={inspect}
					onPointerDown={inspect}
					onPointerLeave={(event) => {
						// A tap keeps its reading until another place is tapped.
						if (event.pointerType !== "touch") onActive(undefined);
					}}
					// The finger was scrolling the page, not pointing at a time.
					onPointerCancel={() => onActive(undefined)}
				>
					{bars.map((bar, index) => {
						const degrees = (start + (index + 0.5) / count) * 360;
						let from = 0;
						return (
							<g
								// biome-ignore lint/suspicious/noArrayIndexKey: A slot is its position.
								key={index}
								transform={`rotate(${degrees} ${CENTER} ${CENTER})`}
								className="usage-clock-slot"
								data-dim={
									active !== undefined && active !== index ? "" : undefined
								}
							>
								<rect
									x={CENTER - thickness / 2}
									y={CENTER - INNER - HEIGHT}
									width={thickness}
									height={HEIGHT}
									rx={CORNER}
									// The slot of the current time stands out.
									fill={
										index === count - 1 ? "var(--clock-now)" : "var(--track)"
									}
								/>
								{bar?.values.map((part, order) => {
									if (!part) return null;
									const height = Math.max(order ? 0 : 3, (part / top) * HEIGHT);
									const y = CENTER - INNER - from;
									from += height;
									return (
										<rect
											// biome-ignore lint/suspicious/noArrayIndexKey: Parts keep their order.
											key={order}
											x={CENTER - thickness / 2}
											y={y - height}
											width={thickness}
											height={height}
											rx={Math.min(CORNER, height / 2)}
											fill={
												order
													? `color-mix(in oklab, ${color} 40%, var(--background))`
													: color
											}
										/>
									);
								})}
							</g>
						);
					})}
					{dial(span, end).map(({ turn, label }) => {
						const [x, y] = point(turn, 189);
						return (
							<text
								key={turn}
								x={x}
								y={y}
								textAnchor="middle"
								dominantBaseline="central"
								className="fill-muted-foreground text-[14px] tabular-nums"
							>
								{label}
							</text>
						);
					})}
				</svg>
				<div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-[13px] leading-5 tabular-nums">
					{named && <span style={{ color: text ?? color }}>{t(title)}</span>}
					{(named || active !== undefined) && (
						<span className="text-xl leading-8 font-medium tracking-tight whitespace-nowrap lg:text-[26px] lg:leading-9">
							{active !== undefined ? (
								inspected ? (
									format(sum(inspected))
								) : (
									t("None")
								)
							) : value === undefined && pending ? (
								<Skeleton className="inline-block h-6 w-20" />
							) : (
								<Tween value={value} format={format} />
							)}
						</span>
					)}
					<span className="text-muted-foreground">
						{/* The blank keeps the reading in place until the note arrives. */}
						{named && active === undefined ? (note ?? "\u00a0") : time}
					</span>
				</div>
			</div>
			<p className="mt-2 text-[13px] text-muted-foreground tabular-nums">
				{t("Full bar: {value}", { value: format(top) })}
			</p>
		</div>
	);
}

const layouts: Record<number, string> = {
	3: "grid-cols-3",
	4: "grid-cols-2 [--clock:15rem] xl:grid-cols-4",
};

/** Usage over time as clocks read together: pointing at a time on one shows it on all. */
export function UsageClocks({
	series,
	...shared
}: {
	series: ClockSeries[];
	range: TimeRange;
	active?: number;
	onActive(index: number | undefined): void;
}) {
	return (
		<div className={`grid gap-6 ${layouts[series.length] ?? ""}`}>
			{series.map((metric) => (
				<Clock
					key={metric.key}
					metric={metric}
					named={series.length > 1}
					{...shared}
				/>
			))}
		</div>
	);
}
