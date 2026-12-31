// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef, useState } from "react";
import { formatTime, getLocale } from "@/i18n";

export interface Bar {
	/** Start of the time slot. */
	time: number;
	/** Stacked from the bottom. */
	values: number[];
}

export interface TimeRange {
	label: string;
	title: string;
	/** Length of one bar. */
	width: number;
	count: number;
	/** Bars between two long ticks of the ruler. */
	major: number;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
export const timeRanges = [
	{
		label: "5 min",
		title: "Last 5 minutes",
		width: 10_000,
		count: 30,
		major: 6,
	},
	{
		label: "1 h",
		title: "Last hour",
		width: 2 * MINUTE_MS,
		count: 30,
		major: 5,
	},
	{
		label: "24 h",
		title: "Last 24 hours",
		width: 30 * MINUTE_MS,
		count: 48,
		major: 12,
	},
] as const satisfies readonly TimeRange[];

/** Only Prometheus remembers this far. */
export const longRanges = [
	{
		label: "7 days",
		title: "Last 7 days",
		width: 3 * HOUR_MS,
		count: 56,
		major: 8,
	},
	{
		label: "30 days",
		title: "Last 30 days",
		width: 24 * HOUR_MS,
		count: 30,
		major: 5,
	},
] as const satisfies readonly TimeRange[];

/** Days start at local midnight, so long slots are counted from there. */
const zone = (time: number) => new Date(time).getTimezoneOffset() * MINUTE_MS;

export const formatSlot = (time: number, width: number) => {
	if (width > HOUR_MS)
		return new Date(time).toLocaleString(getLocale(), {
			day: "numeric",
			month: "short",
			...(width < 24 * HOUR_MS && { hour: "2-digit", minute: "2-digit" }),
		});
	return formatTime(time, {
		hour: "2-digit",
		minute: "2-digit",
		...(width < MINUTE_MS && { second: "2-digit" }),
	});
};

/** Averages measurements into equal time slots; a slot nobody measured stays empty. */
export function toBars(
	samples: { time: number; values: (number | undefined)[] }[],
	{ width, count }: TimeRange,
): (Bar | undefined)[] {
	const last = samples.at(-1)?.time ?? 0;
	const shift = zone(last);
	const slotOf = (time: number) => Math.floor((time - shift) / width);
	const end = slotOf(last);
	const slots: number[][][] = Array.from({ length: count }, () => []);
	for (const { time, values } of samples) {
		if (values.some((value) => value === undefined)) continue;
		slots[count - 1 - (end - slotOf(time))]?.push(
			values.map((value) => value ?? 0),
		);
	}
	return slots.map((slot, index) =>
		slot[0]
			? {
					time: (end - count + 1 + index) * width + shift,
					values: slot[0].map(
						(_, part) =>
							slot.reduce((total, values) => total + (values[part] ?? 0), 0) /
							slot.length,
					),
				}
			: undefined,
	);
}

export const sum = (bar: Bar | undefined) =>
	bar?.values.reduce((total, value) => total + value, 0) ?? 0;

/** The next round figure above a value, in the unit it is read in. */
export function ceiling(value: number, binary: boolean) {
	const unit = binary
		? 1024 ** Math.floor(Math.log(value) / Math.log(1024))
		: 10 ** Math.floor(Math.log10(value));
	const steps = binary
		? [
				1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384,
				512, 768, 1024,
			]
		: [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
	return unit * (steps.find((step) => step * unit >= value) ?? 1024);
}

/** A figure that runs to its new value instead of jumping. */
export function Tween({
	value,
	format,
}: {
	value: number | undefined;
	format(value: number | undefined): string;
}) {
	const [shown, setShown] = useState(value);
	const last = useRef(value);
	useEffect(() => {
		const from = last.current;
		if (
			from === undefined ||
			value === undefined ||
			from === value ||
			window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
		) {
			last.current = value;
			setShown(value);
			return;
		}
		const began = performance.now();
		let frame = requestAnimationFrame(function step(now) {
			const passed = Math.min(1, Math.max(0, (now - began) / 400));
			last.current =
				passed === 1 ? value : from + (value - from) * (1 - (1 - passed) ** 3);
			setShown(last.current);
			if (passed < 1) frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	}, [value]);
	return format(value === undefined ? undefined : (shown ?? value));
}

/** Heights of the bars that stand in for the first measures. */
const waitingHeights = [34, 52, 41, 63, 48, 72, 56, 38, 60, 45];

export function UsageBars({
	label,
	bars,
	pending = false,
	range,
	color,
	minimumTop,
	binary = false,
	format,
	formatScale,
	active,
	onActive,
}: {
	label: string;
	bars: (Bar | undefined)[];
	/** Measures are on their way: an empty chart shows its placeholder. */
	pending?: boolean;
	range: TimeRange;
	color: string;
	/** Keeps idle noise from filling the chart. */
	minimumTop: number;
	/** The scale steps by 1024, for bytes. */
	binary?: boolean;
	format(values: number[]): string;
	/** Writes the figure at the top of the scale. */
	formatScale(value: number): string;
	/** Bar being inspected; share it to inspect several charts at once. */
	active?: number;
	onActive(index: number | undefined): void;
}) {
	const top = ceiling(Math.max(minimumTop, ...bars.map(sum)), binary);
	const inspected = active === undefined ? undefined : bars[active];
	const center = (((active ?? 0) + 0.5) / bars.length) * 100;
	const measured = bars.findIndex((bar) => bar);
	const waiting = pending && measured < 0;
	const first =
		measured < 0
			? undefined
			: (bars[measured]?.time ?? 0) - measured * range.width;
	return (
		<div className="usage" style={{ "--series": color } as React.CSSProperties}>
			{/* Without a single reading, the top of the scale would be an invented figure. */}
			{measured >= 0 && (
				<span aria-hidden="true" className="usage-scale">
					{formatScale(top)}
				</span>
			)}
			<div
				role="img"
				aria-label={label}
				aria-busy={waiting}
				className="usage-bars"
				data-waiting={waiting ? "" : undefined}
				data-inspecting={inspected ? "" : undefined}
				onPointerLeave={(event) => {
					// A tap keeps its reading until another place is tapped.
					if (event.pointerType !== "touch") onActive(undefined);
				}}
				// The finger was scrolling the page, not pointing at a time.
				onPointerCancel={() => onActive(undefined)}
			>
				{bars.map((bar, index) => {
					let stacked = 0;
					return (
						<div
							// biome-ignore lint/suspicious/noArrayIndexKey: A slot is its position.
							key={index}
							className="usage-slot"
							data-active={inspected && active === index ? "" : undefined}
							onPointerEnter={() => onActive(bar ? index : undefined)}
						>
							{waiting && (
								<span
									style={
										{
											"--offset": `${100 - (waitingHeights[index % waitingHeights.length] ?? 50)}%`,
										} as React.CSSProperties
									}
								/>
							)}
							{bar?.values.map((value, part) => {
								stacked += value;
								return (
									<span
										// biome-ignore lint/suspicious/noArrayIndexKey: Parts keep their order.
										key={part}
										data-part={part}
										hidden={value === 0}
										style={
											{
												"--offset": `${(1 - stacked / top) * 100}%`,
											} as React.CSSProperties
										}
									/>
								);
							})}
						</div>
					);
				})}
				{inspected && (
					<div
						className="usage-level"
						style={{ bottom: `${(sum(inspected) / top) * 100}%` }}
					>
						<span data-side={center < 50 ? "right" : "left"}>
							{format(inspected.values)}
						</span>
					</div>
				)}
			</div>
			<div
				aria-hidden="true"
				className="usage-ruler"
				style={
					{
						"--slots": bars.length,
						"--major": range.major,
					} as React.CSSProperties
				}
			/>
			<div aria-hidden="true" className="usage-axis">
				{inspected ? (
					<span
						className="usage-time"
						style={{ left: `clamp(2.25rem, ${center}%, calc(100% - 2.25rem))` }}
					>
						{formatSlot(inspected.time, range.width)}
					</span>
				) : (
					first !== undefined && (
						<>
							<span>{formatSlot(first, range.width)}</span>
							<span>
								{formatSlot(
									first + (bars.length - 1) * range.width,
									range.width,
								)}
							</span>
						</>
					)
				)}
			</div>
		</div>
	);
}
