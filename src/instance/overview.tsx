// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Copy, Glyph } from "@/layout/controls";
import {
	CertificateIcon,
	CpuIcon,
	NetworksIcon,
	PlugIcon,
	TransmissionIcon,
	UsbIcon,
	VolumesIcon,
} from "@/layout/icons";
import { formatBytes, formatPercent, formatRate } from "@/monitoring/format";
import { allocatedTime, measure, POLL_INTERVAL_MS } from "@/monitoring/monitor";
import { Tween, timeRanges, toBars, UsageBars } from "@/monitoring/usage-bars";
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
				allocated: allocatedTime(instance),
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
		color: "var(--chart-lead)",
		binary: false,
		read: ({ cpu }: Point) => [cpu],
		format: formatPercent,
		minimumTop: 1,
	},
	{
		key: "memory",
		title: "Memory",
		color: "var(--series-2)",
		binary: true,
		read: ({ memory }: Point) => [memory],
		format: formatBytes,
		minimumTop: 1,
	},
	{
		key: "network",
		title: "Network",
		color: "var(--positive)",
		binary: true,
		read: ({ received, sent }: Point) => [received, sent],
		format: formatRate,
		minimumTop: 1024,
	},
	{
		key: "disk",
		title: "Disk",
		color: "var(--series-3)",
		binary: true,
		read: ({ disk }: Point) => [disk],
		format: formatBytes,
		minimumTop: 1,
	},
] as const;

function Chart({
	metric,
	points,
	note,
	warming,
	active,
	onActive,
}: {
	metric: (typeof metrics)[number];
	points: Point[];
	note?: string;
	/** Rates need two answers before they say anything. */
	warming: boolean;
	active?: number;
	onActive(index: number | undefined): void;
}) {
	const t = useT();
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
			<p className="text-[13px]">{t(metric.title)}</p>
			<div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
				<span className="text-xl leading-8 font-medium tracking-tight whitespace-nowrap">
					{latest && !(warming && total === undefined) ? (
						<Tween value={total} format={metric.format} />
					) : (
						<span className="inline-flex h-8 items-center">
							<Skeleton className="h-5 w-16" />
						</span>
					)}
				</span>
				<span className="text-[13px] text-muted-foreground">{note}</span>
			</div>
			<UsageBars
				label={t("{title} history", { title: t(metric.title) })}
				bars={bars}
				range={range}
				color={metric.color}
				minimumTop={metric.minimumTop}
				binary={metric.binary}
				formatScale={metric.format}
				format={([first, second]) =>
					metric.key === "network"
						? t("{first} in, {second} out", {
								first: formatRate(first),
								second: formatRate(second),
							})
						: metric.format(first)
				}
				active={active}
				onActive={onActive}
			/>
		</div>
	);
}

function Group({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section aria-label={title} className="min-w-0">
			<h2 className="mb-2 text-sm font-medium">{title}</h2>
			<dl className="striped -mx-1.5 text-sm sm:-mx-3">{children}</dl>
		</section>
	);
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
	<div className="flex min-h-10 items-center justify-between gap-4 rounded-lg px-1.5 py-2 sm:px-3">
		<dt className="shrink-0 text-muted-foreground">{label}</dt>
		<dd className="min-w-0 text-right break-all tabular-nums">{children}</dd>
	</div>
);

const deviceIcons: Record<string, typeof NetworksIcon> = {
	nic: NetworksIcon,
	disk: VolumesIcon,
	gpu: CpuIcon,
	pci: CpuIcon,
	usb: UsbIcon,
	proxy: TransmissionIcon,
	"unix-char": PlugIcon,
	"unix-block": PlugIcon,
	tpm: CertificateIcon,
};

/** Names people recognise for the device fields they usually set. */
const deviceFields: Record<string, string> = {
	network: "Network",
	parent: "Parent",
	pool: "Pool",
	path: "Path",
	size: "Size",
	source: "Source",
	hwaddr: "MAC",
	host_name: "Interface",
	listen: "Listen",
	connect: "Connect",
	pci: "PCI",
	vendorid: "Vendor",
	productid: "Product",
	serial: "Serial",
	gputype: "GPU type",
	mode: "Mode",
	uid: "UID",
	gid: "GID",
	required: "Required",
};

/** Fields that name something this application has a page for. */
const devicePages: Record<string, string> = {
	network: "networks",
	pool: "storage-pools",
};

function DeviceValue({ field, value }: { field: string; value: string }) {
	const page = devicePages[field];
	if (!page) return value;
	return (
		<Link
			to={`/${page}` as never}
			search={{ [field]: value } as never}
			className="item-link"
		>
			{value}
			<Glyph name="open" />
		</Link>
	);
}

function Devices({
	devices,
}: {
	devices: Record<string, Record<string, string>>;
}) {
	const t = useT();
	const entries = Object.entries(devices);
	if (!entries.length) return null;
	return (
		<section aria-label={t("Devices")} className="min-w-0">
			<h2 className="mb-2 text-sm font-medium">{t("Devices")}</h2>
			<div className="-mx-1.5 space-y-4 text-sm sm:-mx-3">
				{entries.map(([name, device]) => {
					const Icon = deviceIcons[device.type];
					const fields = Object.entries(device).filter(
						([key, value]) => key !== "type" && key !== "name" && value !== "",
					);
					return (
						<div key={name}>
							<div className="flex min-h-10 items-center gap-2.5 px-1.5 sm:px-3">
								{Icon ? (
									<Icon className="size-4 shrink-0 text-muted-foreground" />
								) : (
									<span className="size-4 shrink-0" />
								)}
								<span className="min-w-0 truncate">{name}</span>
								<span className="ml-auto shrink-0 text-[13px] text-muted-foreground">
									{device.type}
								</span>
							</div>
							{fields.length > 0 && (
								<dl className="mt-0.5 pl-[1.625rem]">
									{fields.map(([key, value]) => (
										<div
											key={key}
											className="flex min-h-9 items-center justify-between gap-4 rounded-lg px-3"
										>
											<dt className="shrink-0 text-muted-foreground">
												{t(deviceFields[key] ?? key)}
											</dt>
											<dd className="min-w-0 text-right break-all tabular-nums">
												<DeviceValue field={key} value={value} />
											</dd>
										</div>
									))}
								</dl>
							)}
						</div>
					);
				})}
			</div>
		</section>
	);
}

export function InstanceOverview() {
	const t = useT();
	const { instance } = useInstance();
	const [active, setActive] = useState<number>();
	const points = useHistory(instance);
	const config = instance.expanded_config ?? instance.config;
	const disk = rootDisk(instance);
	const notes = {
		cpu:
			config["limits.cpu"] &&
			(/^\d+$/.test(config["limits.cpu"])
				? t("of {value} threads", { value: config["limits.cpu"] })
				: t("threads {value}", { value: config["limits.cpu"] })),
		memory: instance.state?.memory?.total
			? t("of {total}", { total: formatBytes(instance.state.memory.total) })
			: undefined,
		network: t("in and out"),
		disk: disk?.total
			? t("of {total}", { total: formatBytes(disk.total) })
			: undefined,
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
		<div className="space-y-8">
			<div className="small-charts grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4 lg:gap-x-8">
				{metrics.map((metric) => (
					<Chart
						key={metric.key}
						metric={metric}
						points={points}
						note={notes[metric.key]}
						warming={
							instance.status === "Running" &&
							points.length < 2 &&
							(metric.key === "cpu" || metric.key === "network")
						}
						active={active}
						onActive={setActive}
					/>
				))}
			</div>
			<div className="grid gap-8 lg:grid-cols-2 2xl:grid-cols-4">
				<Group title={t("Addresses")}>
					{addresses.length ? (
						addresses.map((address) => (
							<Row
								key={`${address.name}${address.address}`}
								label={address.name}
							>
								<Copy mono value={address.address} />
							</Row>
						))
					) : (
						<Row label={t("Network")}>{t("None")}</Row>
					)}
				</Group>
				<Group title={t("Details")}>
					{instance.description && (
						<Row label={t("Description")}>{instance.description}</Row>
					)}
					<Row label={t("Image")}>
						{image && config["volatile.base_image"] ? (
							<Link
								to={"/images" as never}
								search={{ image: config["volatile.base_image"] } as never}
								className="item-link"
							>
								{image}
							</Link>
						) : (
							image || t("None")
						)}
					</Row>
					<Row label={t("Architecture")}>{instance.architecture}</Row>
					<Row label={t("Created")}>{formatDate(instance.created_at)}</Row>
					<Row label={t("Last started")}>
						{formatDate(instance.last_used_at)}
					</Row>
					<Row label={t("Profiles")}>
						{instance.profiles.join(", ") || t("None")}
					</Row>
					{instance.location && instance.location !== "none" && (
						<Row label={t("Location")}>{instance.location}</Row>
					)}
				</Group>
				<div className="min-w-0 space-y-8">
					<Group title={t("Limits")}>
						{limits.length ? (
							limits.map(([key, value]) => (
								<Row key={key} label={key.slice(7)}>
									{value}
								</Row>
							))
						) : (
							<Row label={t("Processor and memory")}>{t("None")}</Row>
						)}
					</Group>
				</div>
				<Devices devices={instance.expanded_devices ?? {}} />
			</div>
		</div>
	);
}
