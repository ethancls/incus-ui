// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { formatTime } from "@/i18n";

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
}

const MINUTE_MS = 60_000;
export const timeRanges = [
	{
		label: "5 min",
		title: "Last 5 minutes",
		width: 10_000,
		count: 30,
	},
	{
		label: "1 h",
		title: "Last hour",
		width: 2 * MINUTE_MS,
		count: 30,
	},
	{
		label: "24 h",
		title: "Last 24 hours",
		width: 30 * MINUTE_MS,
		count: 48,
	},
] as const satisfies readonly TimeRange[];

const formatSlot = (time: number, width: number) =>
	formatTime(time, {
		hour: "2-digit",
		minute: "2-digit",
		...(width < MINUTE_MS && { second: "2-digit" }),
	});

/** Averages measurements into equal time slots; a slot nobody measured stays empty. */
export function toBars(
	samples: { time: number; values: (number | undefined)[] }[],
	{ width, count }: TimeRange,
): (Bar | undefined)[] {
	const end = Math.floor((samples.at(-1)?.time ?? 0) / width);
	const slots: number[][][] = Array.from({ length: count }, () => []);
	for (const { time, values } of samples) {
		if (values.some((value) => value === undefined)) continue;
		slots[count - 1 - (end - Math.floor(time / width))]?.push(
			values.map((value) => value ?? 0),
		);
	}
	return slots.map((slot, index) =>
		slot[0]
			? {
					time: (end - count + 1 + index) * width,
					values: slot[0].map(
						(_, part) =>
							slot.reduce((total, values) => total + (values[part] ?? 0), 0) /
							slot.length,
					),
				}
			: undefined,
	);
}

const sum = (bar: Bar | undefined) =>
	bar?.values.reduce((total, value) => total + value, 0) ?? 0;

export function UsageBars({
	label,
	bars,
	range,
	color,
	minimumTop,
	format,
	active,
	onActive,
}: {
	label: string;
	bars: (Bar | undefined)[];
	range: TimeRange;
	color: string;
	/** Keeps idle noise from filling the chart. */
	minimumTop: number;
	format(values: number[]): string;
	/** Bar being inspected; share it to inspect several charts at once. */
	active?: number;
	onActive(index: number | undefined): void;
}) {
	const top = Math.max(minimumTop, ...bars.map(sum)) * 1.12;
	const inspected = active === undefined ? undefined : bars[active];
	const center = (((active ?? 0) + 0.5) / bars.length) * 100;
	return (
		<div
			role="img"
			aria-label={label}
			className="usage-bars"
			style={{ "--series": color } as React.CSSProperties}
			data-inspecting={inspected ? "" : undefined}
			onPointerLeave={() => onActive(undefined)}
		>
			{bars.map((bar, index) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: A slot is its position.
					key={index}
					className="usage-slot"
					data-active={inspected && active === index ? "" : undefined}
					onPointerEnter={() => onActive(bar ? index : undefined)}
				>
					{bar?.values.map((value, part) => (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: Parts keep their order.
							key={part}
							data-part={part}
							hidden={value === 0}
							style={{ height: `${(value / top) * 100}%` }}
						/>
					))}
				</div>
			))}
			{inspected && (
				<>
					<div
						className="usage-level"
						style={{ bottom: `${(sum(inspected) / top) * 100}%` }}
					>
						<span data-side={center < 50 ? "right" : "left"}>
							{format(inspected.values)}
						</span>
					</div>
					<span
						className="usage-time"
						style={{ left: `clamp(2.5rem, ${center}%, calc(100% - 2.5rem))` }}
					>
						{formatSlot(inspected.time, range.width)}
					</span>
				</>
			)}
		</div>
	);
}
