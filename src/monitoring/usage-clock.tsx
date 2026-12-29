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
	bars: (Bar | undefined)[];
	value: number | undefined;
	note?: string;
	minimumTop: number;
	binary: boolean;
	format(value: number | undefined): string;
}

const MINUTE = 60_000;
/** Inner radius and height of the bars of each ring, from the outside in. */
const RINGS = [144, 100, 56];
const HEIGHT = 36;
const CENTER = 200;

/** Milliseconds since local midnight, so hours fall where a clock has them. */
const localTime = (time: number) =>
	time - new Date(time).getTimezoneOffset() * MINUTE;

/** The figures around the dial, with their place in one turn. */
function dial(span: number, end: number) {
	const hours = span > 60 * MINUTE;
	const step = hours ? 180 * MINUTE : span > 5 * MINUTE ? 5 * MINUTE : MINUTE;
	return Array.from({ length: span / step }, (_, index) => {
		const at = index * step;
		// The last time the hand passed here.
		const passed = end - ((((end - at) % span) + span) % span);
		const figure = Math.floor(passed / (hours ? 60 * MINUTE : MINUTE));
		return {
			turn: at / span,
			label: String(figure % (hours ? 24 : 60)).padStart(2, "0"),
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
					<line
						key={index}
						x1={100}
						x2={100}
						y1={4}
						y2={28}
						strokeWidth={5}
						transform={`rotate(${((index + 0.5) / TICKS.length) * 360} 100 100)`}
						// Anything in use lights at least one bar.
						stroke={
							(index / TICKS.length) * 100 < value ? color : "var(--track)"
						}
						className="transition-[stroke] duration-300"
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

/** Usage over time around a clock face: one turn is the whole range, one ring a metric. */
export function UsageClock({
	series,
	range,
	active,
	onActive,
}: {
	series: ClockSeries[];
	range: TimeRange;
	active?: number;
	onActive(index: number | undefined): void;
}) {
	const t = useT();
	const { width, count } = range;
	const span = width * count;
	const known = series.flatMap(({ bars }) => {
		const index = bars.findIndex((bar) => bar);
		return index < 0 ? [] : (bars[index]?.time ?? 0) - index * width;
	})[0];
	const first = known ?? Math.floor(Date.now() / width - count + 1) * width;
	const end = localTime(first + span);
	const start = (((end % span) + span) % span) / span;
	const inspected =
		active !== undefined && series.some(({ bars }) => bars[active])
			? active
			: undefined;

	const inspect = (event: PointerEvent<SVGSVGElement>) => {
		const box = event.currentTarget.getBoundingClientRect();
		const x = event.clientX - box.left - box.width / 2;
		const y = event.clientY - box.top - box.height / 2;
		const radius = (Math.hypot(x, y) / box.width) * 2 * CENTER;
		if (radius < 48 || radius > 184) return onActive(undefined);
		const turn = Math.atan2(y, x) / (2 * Math.PI) + 0.25 - start;
		onActive(Math.floor((turn - Math.floor(turn)) * count));
	};
	const [handX, handY] = point(start, RINGS[0] + HEIGHT + 1);
	const [rootX, rootY] = point(start, RINGS[2] - 3);

	return (
		<div className="flex flex-col items-center gap-8 pt-12 md:flex-row md:justify-center md:gap-16 md:pt-2">
			<div className="relative aspect-square w-full max-w-92 shrink-0">
				<svg
					viewBox="0 0 400 400"
					role="img"
					aria-label={t("Usage")}
					className="usage-clock size-full"
					onPointerMove={inspect}
					onPointerDown={inspect}
					onPointerLeave={(event) => {
						// A tap keeps its reading until another place is tapped.
						if (event.pointerType !== "touch") onActive(undefined);
					}}
				>
					{series.map(({ key, bars, color, minimumTop, binary }, ring) => {
						const inner = RINGS[ring] ?? 0;
						const top = ceiling(Math.max(minimumTop, ...bars.map(sum)), binary);
						const thickness = ((2 * Math.PI * inner) / count) * 0.58;
						return (
							<g key={key} strokeWidth={thickness}>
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
												inspected !== undefined && inspected !== index
													? ""
													: undefined
											}
										>
											<line
												x1={CENTER}
												x2={CENTER}
												y1={CENTER - inner}
												y2={CENTER - inner - HEIGHT}
												stroke="var(--track)"
											/>
											{bar?.values.map((value, part) => {
												if (!value) return null;
												const height = Math.max(
													part ? 0 : 2,
													(value / top) * HEIGHT,
												);
												const y = CENTER - inner - from;
												from += height;
												return (
													<line
														// biome-ignore lint/suspicious/noArrayIndexKey: Parts keep their order.
														key={part}
														x1={CENTER}
														x2={CENTER}
														y1={y}
														y2={y - height}
														stroke={
															part
																? `color-mix(in oklab, ${color} 40%, var(--background))`
																: color
														}
													/>
												);
											})}
										</g>
									);
								})}
							</g>
						);
					})}
					<line
						x1={rootX}
						y1={rootY}
						x2={handX}
						y2={handY}
						stroke="var(--foreground)"
						strokeWidth={1.5}
						strokeLinecap="round"
					/>
					{dial(span, end).map(({ turn, label }) => {
						const [x, y] = point(turn, 191);
						return (
							<text
								key={turn}
								x={x}
								y={y}
								textAnchor="middle"
								dominantBaseline="central"
								className="fill-muted-foreground text-[11px] tabular-nums"
							>
								{label}
							</text>
						);
					})}
				</svg>
				<span className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] font-medium tabular-nums">
					{known !== undefined &&
						formatSlot(first + (inspected ?? count - 1) * width, width)}
				</span>
			</div>
			<dl className="grid w-full grid-cols-3 gap-x-4 gap-y-6 md:w-44 md:grid-cols-1">
				{series.map(
					({ key, title, color, bars, value, note, format, ...scale }) => {
						const bar = inspected === undefined ? undefined : bars[inspected];
						const top = ceiling(
							Math.max(scale.minimumTop, ...bars.map(sum)),
							scale.binary,
						);
						return (
							<div key={key} className="min-w-0">
								<dt className="text-[13px]" style={{ color }}>
									{t(title)}
								</dt>
								<dd className="tabular-nums">
									<span className="block text-xl leading-9 font-medium tracking-tight whitespace-nowrap md:text-[28px]">
										{inspected !== undefined ? (
											bar ? (
												format(sum(bar))
											) : (
												t("None")
											)
										) : value === undefined ? (
											<Skeleton className="inline-block h-6 w-20" />
										) : (
											<Tween value={value} format={format} />
										)}
									</span>
									<span className="block text-[13px] text-muted-foreground">
										{note}
									</span>
									<span className="block text-[13px] text-muted-foreground">
										{t("Full bar: {value}", { value: format(top) })}
									</span>
								</dd>
							</div>
						);
					},
				)}
			</dl>
		</div>
	);
}
