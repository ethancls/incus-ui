// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { Copy } from "@/layout/controls";
import { formatBytes, formatPercent, formatRate } from "@/monitoring/format";
import { measure, POLL_INTERVAL_MS } from "@/monitoring/monitor";
import { timeRanges, toBars, UsageBars } from "@/monitoring/usage-bars";
import { formatDate, type InstanceDetail } from "./api.ts";
import { useInstance } from "./context.ts";

type Counters = NonNullable<Parameters<typeof measure>[0]>;

interface Point {
	time: number;
	cpu?: number;
	memory?: number;
	disk?: number;
	received?: number;
	sent?: number;
}

const histories = new Map<string, { points: Point[]; counters?: Counters }>();

const rootDisk = (instance: InstanceDetail) => {
	const found = Object.entries(instance.expanded_devices ?? {}).find(
		([, device]) => device.type === "disk" && device.path === "/",
	);
	const usage = found && instance.state?.disk?.[found[0]];
	return usage && usage.usage >= 0 ? usage : undefined;
};

/** Incus keeps no usage history, so it starts when this page is first opened. */
function useHistory(instance: InstanceDetail) {
	const key = `${instance.project}/${instance.name}`;
	const [points, setPoints] = useState(() => histories.get(key)?.points ?? []);
	useEffect(() => {
		const time = Date.now();
		const saved = histories.get(key) ?? { points: [] };
		const last = saved.points.at(-1);
		if (last && time - last.time < POLL_INTERVAL_MS / 2) return;
		const { state } = instance;
		let counters: Counters | undefined;
		if (instance.status === "Running" && state?.cpu) {
			let received = 0;
			let sent = 0;
			for (const device of Object.values(state.network ?? {})) {
				if (device.type === "loopback") continue;
				received += device.counters.bytes_received;
				sent += device.counters.bytes_sent;
			}
			counters = {
				time,
				cpu: state.cpu.usage,
				allocated: state.cpu.allocated_time,
				received,
				sent,
			};
		}
		const rates = measure(saved.counters, counters, undefined);
		const next = [
			...saved.points,
			{
				time,
				cpu: rates.cpuLoad,
				memory: counters ? state?.memory?.usage : undefined,
				disk: rootDisk(instance)?.usage,
				received: rates.received,
				sent: rates.sent,
			},
		].slice(-360);
		histories.set(key, { points: next, counters });
		setPoints(next);
	}, [instance, key]);
	return points;
}

const metrics = [
	{
		key: "cpu",
		title: "Processor",
		color: "var(--primary)",
		read: ({ cpu }: Point) => [cpu],
		format: formatPercent,
		minimumTop: 1,
	},
	{
		key: "memory",
		title: "Memory",
		color: "var(--series-2)",
		read: ({ memory }: Point) => [memory],
		format: formatBytes,
		minimumTop: 1,
	},
	{
		key: "network",
		title: "Network",
		color: "var(--positive)",
		read: ({ received, sent }: Point) => [received, sent],
		format: formatRate,
		minimumTop: 1024,
	},
	{
		key: "disk",
		title: "Disk",
		color: "var(--foreground)",
		read: ({ disk }: Point) => [disk],
		format: formatBytes,
		minimumTop: 1,
	},
] as const;

function Chart({
	metric,
	points,
	note,
}: {
	metric: (typeof metrics)[number];
	points: Point[];
	note?: string;
}) {
	const [active, setActive] = useState<number>();
	const range = timeRanges[0];
	const bars = toBars(
		points.map((point) => ({ time: point.time, values: metric.read(point) })),
		range,
	);
	const latest = points.at(-1);
	const values = latest && metric.read(latest);
	const total = values?.every((value) => value !== undefined)
		? values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
		: undefined;
	return (
		<div className="min-w-0">
			<p className="text-[13px]">{metric.title}</p>
			<div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
				<span className="text-xl leading-9 font-medium tracking-tight whitespace-nowrap sm:text-[28px]">
					{latest ? (
						metric.format(total)
					) : (
						<Skeleton className="inline-block h-6 w-20" />
					)}
				</span>
				<span className="text-[13px] text-(--faint)">{note}</span>
			</div>
			<UsageBars
				label={`${metric.title} history`}
				bars={bars}
				range={range}
				color={metric.color}
				minimumTop={metric.minimumTop}
				format={([first, second]) =>
					metric.key === "network"
						? `${formatRate(first)} in, ${formatRate(second)} out`
						: metric.format(first)
				}
				active={active}
				onActive={setActive}
			/>
		</div>
	);
}

function Group({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section aria-label={title} className="min-w-0">
			<h2 className="mb-2 text-sm font-medium">{title}</h2>
			<dl className="striped -mx-3 text-sm">{children}</dl>
		</section>
	);
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
	<div className="flex min-h-10 items-center justify-between gap-4 rounded-lg px-3 py-2">
		<dt className="shrink-0 text-muted-foreground">{label}</dt>
		<dd className="min-w-0 text-right break-all tabular-nums">{children}</dd>
	</div>
);

export function InstanceOverview() {
	const { instance } = useInstance();
	const points = useHistory(instance);
	const config = instance.expanded_config ?? instance.config;
	const disk = rootDisk(instance);
	const notes = {
		cpu:
			config["limits.cpu"] &&
			(/^\d+$/.test(config["limits.cpu"])
				? `of ${config["limits.cpu"]} threads`
				: `threads ${config["limits.cpu"]}`),
		memory: instance.state?.memory?.total
			? `of ${formatBytes(instance.state.memory.total)}`
			: undefined,
		network: "in and out",
		disk: disk?.total ? `of ${formatBytes(disk.total)}` : undefined,
	};
	const addresses = Object.entries(instance.state?.network ?? {})
		.filter(([, device]) => device.type !== "loopback")
		.flatMap(([name, device]) =>
			device.addresses
				.filter((address) => address.scope !== "local")
				.map((address) => ({ name, ...address })),
		);
	const limits = Object.entries(config).filter(([key]) =>
		key.startsWith("limits."),
	);
	const image =
		config["image.description"] ||
		[config["image.os"], config["image.release"]].filter(Boolean).join(" ");
	return (
		<div className="space-y-10">
			<div className="grid gap-x-10 gap-y-8 md:grid-cols-2 2xl:grid-cols-4">
				{metrics.map((metric) => (
					<Chart
						key={metric.key}
						metric={metric}
						points={points}
						note={notes[metric.key]}
					/>
				))}
			</div>
			<div className="grid gap-10 lg:grid-cols-2 2xl:grid-cols-3">
				<Group title="Details">
					{instance.description && (
						<Row label="Description">{instance.description}</Row>
					)}
					<Row label="Image">
						{image && config["volatile.base_image"] ? (
							<Link
								to="/$"
								params={{ _splat: "images" }}
								search={{ image: config["volatile.base_image"] } as never}
								className="item-link"
							>
								{image}
							</Link>
						) : (
							image || "–"
						)}
					</Row>
					<Row label="Architecture">{instance.architecture}</Row>
					<Row label="Created">{formatDate(instance.created_at)}</Row>
					<Row label="Last started">{formatDate(instance.last_used_at)}</Row>
					<Row label="Profiles">{instance.profiles.join(", ") || "–"}</Row>
					{instance.location && instance.location !== "none" && (
						<Row label="Location">{instance.location}</Row>
					)}
				</Group>
				<div className="min-w-0 space-y-10">
					<Group title="Addresses">
						{addresses.length ? (
							addresses.map((address) => (
								<Row
									key={`${address.name}${address.address}`}
									label={address.name}
								>
									<Copy value={address.address} />
								</Row>
							))
						) : (
							<Row label="Network">–</Row>
						)}
					</Group>
					<Group title="Limits">
						{limits.length ? (
							limits.map(([key, value]) => (
								<Row key={key} label={key.slice(7)}>
									{value}
								</Row>
							))
						) : (
							<Row label="Processor and memory">None</Row>
						)}
					</Group>
				</div>
				<Group title="Devices">
					{Object.entries(instance.expanded_devices ?? {}).map(
						([name, device]) => (
							<Row key={name} label={name}>
								{[
									device.type,
									device.pool,
									device.network ?? device.parent,
									device.path ?? device.source,
									device.size,
								]
									.filter(Boolean)
									.join(" · ")}
							</Row>
						),
					)}
				</Group>
			</div>
		</div>
	);
}
