// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { type AccessEntry, sortAccess } from "@/access/roles";
import { readCertificateNames } from "@/activity/api";
import { useInstancePast } from "@/activity/past";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { Copy, Glyph, MetricTabs } from "@/layout/controls";
import {
	CertificateIcon,
	CpuIcon,
	NetworksIcon,
	PlugIcon,
	TransmissionIcon,
	UsbIcon,
	VolumesIcon,
} from "@/layout/icons";
import { Group, Row } from "@/layout/pairs";
import { formatBytes, formatPercent, formatRate } from "@/monitoring/format";
import {
	type Bar,
	type TimeRange,
	Tween,
	timeRanges,
	toBars,
	UsageBars,
} from "@/monitoring/usage-bars";
import { UsageClocks } from "@/monitoring/usage-clock";
import { useUsageView } from "@/monitoring/usage-controls";
import { formatDate, instancePath, list } from "./api.ts";
import { useInstance } from "./context.ts";
import { type Point, rootDisk, useHistory, withDisk } from "./history.ts";
import { useLoad } from "./use-load.ts";

const metrics = [
	{
		key: "cpu",
		title: "Processor",
		color: "var(--chart-lead)",
		text: "var(--primary-text)",
		binary: false,
		read: ({ cpu }: Point) => [cpu],
		format: formatPercent,
		minimumTop: 0.2,
	},
	{
		key: "memory",
		title: "Memory",
		color: "var(--series-2)",
		text: "var(--series-2-text)",
		binary: true,
		read: ({ memory }: Point) => [memory],
		format: formatBytes,
		minimumTop: 1,
	},
	{
		key: "network",
		title: "Network",
		color: "var(--positive)",
		text: "var(--positive-text)",
		binary: true,
		read: ({ received, sent }: Point) => [received, sent],
		format: formatRate,
		minimumTop: 1024,
	},
	{
		key: "disk",
		title: "Disk",
		color: "var(--series-3)",
		text: "var(--series-3-text)",
		binary: true,
		read: ({ disk }: Point) => [disk],
		format: formatBytes,
		minimumTop: 1,
	},
] as const;

interface Reading {
	metric: (typeof metrics)[number];
	bars: (Bar | undefined)[];
	value: number | undefined;
	note?: string;
	/** Rates need two answers before they say anything. */
	warming: boolean;
}

function Figure({ metric, value, note, warming }: Reading) {
	const t = useT();
	return (
		<>
			<span className="block text-[13px]">{t(metric.title)}</span>
			<span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
				<span className="text-xl leading-8 font-medium tracking-tight whitespace-nowrap">
					{warming ? (
						<span className="inline-flex h-8 items-center align-top">
							<Skeleton className="h-5 w-16" />
						</span>
					) : (
						<Tween value={value} format={metric.format} />
					)}
				</span>
				{/* On a phone the note has its own line, so its arrival moves nothing. */}
				<span className="text-[13px] text-muted-foreground max-sm:min-h-5 max-sm:w-full">
					{note}
				</span>
			</span>
		</>
	);
}

function Bars({
	metric,
	bars,
	warming,
	range,
	active,
	onActive,
}: Reading & {
	range: TimeRange;
	active?: number;
	onActive(index: number | undefined): void;
}) {
	const t = useT();
	return (
		<UsageBars
			label={t("{title} history", { title: t(metric.title) })}
			bars={bars}
			pending={warming}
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
	);
}

/** Every metric of the instance over one range, read together. */
function Usage({
	readings,
	range,
	clock,
}: {
	readings: Reading[];
	range: TimeRange;
	clock: boolean;
}) {
	const [active, setActive] = useState<number>();
	const [selected, setSelected] = useState<string>(metrics[0].key);
	const shared = { range, active, onActive: setActive };
	const clocks = (shown: Reading[]) => (
		<UsageClocks
			series={shown.map(({ metric, bars, value, note, warming }) => ({
				...metric,
				bars,
				value,
				note,
				pending: warming,
			}))}
			{...shared}
		/>
	);
	const chosen = readings.filter(({ metric }) => metric.key === selected);
	return (
		<>
			{/* Four charts are too small to read on a phone, so a figure chooses one. */}
			<div className="space-y-4 sm:hidden">
				<MetricTabs
					value={selected}
					onChange={(key) => {
						setSelected(key);
						setActive(undefined);
					}}
					className="grid-cols-2"
					choices={readings.map((reading) => ({
						value: reading.metric.key as string,
						content: (
							<span className="block" style={{ color: reading.metric.text }}>
								<Figure {...reading} />
							</span>
						),
					}))}
				/>
				<div>
					{clock
						? clocks(chosen)
						: chosen.map((reading) => (
								<div key={reading.metric.key} className="short-chart min-w-0">
									<Bars {...reading} {...shared} />
								</div>
							))}
				</div>
			</div>
			<div className="hidden sm:block">
				{clock ? (
					clocks(readings)
				) : (
					<div className="small-charts grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4 lg:gap-x-8">
						{readings.map((reading) => (
							<div key={reading.metric.key} className="min-w-0">
								<Figure {...reading} />
								<Bars {...reading} {...shared} />
							</div>
						))}
					</div>
				)}
			</div>
		</>
	);
}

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

/** Ports of this server that lead into the instance; one bound inside it exposes nothing. */
const isExposed = (device: Record<string, string>) =>
	device.type === "proxy" &&
	!["instance", "guest", "container"].includes(device.bind ?? "");

const limitNames: Record<string, string> = {
	"limits.cpu": "Processor",
	"limits.memory": "Memory",
	"limits.processes": "Processes",
};

const roles: Record<string, string> = {
	admin: "Administrator",
	operator: "Operator",
	user: "User",
	view: "Viewer",
};

/** Who may reach the instance, as Incus works it out; it is changed on the Access page. */
export function WhoHasAccess() {
	const t = useT();
	const { instance } = useInstance();
	const url = instancePath(instance, "/access");
	const { data, error } = useLoad(url, async (signal) => {
		const [entries, names] = await Promise.all([
			list<AccessEntry>(url, signal),
			// Restricted callers cannot list certificates; the fingerprint then stays.
			readCertificateNames().catch((): Record<string, string> => ({})),
		]);
		return sortAccess(
			entries.map((entry) => ({
				...entry,
				name:
					names[entry.identifier] ??
					(/^[0-9a-f]{64}$/.test(entry.identifier)
						? entry.identifier.slice(0, 12)
						: entry.identifier),
			})),
			(entry) => entry.name,
		);
	});
	const { hash } = useLocation();
	const section = useRef<HTMLDivElement>(null);
	const ready = !!(data || error);
	useEffect(() => {
		if (ready && hash === "access")
			section.current?.scrollIntoView?.({ block: "nearest" });
	}, [ready, hash]);
	return (
		<div ref={section} className="min-w-0">
			<Group title={t("Who has access")}>
				{error && <Row label={t("Error")}>{error}</Row>}
				{!ready && (
					<Row label={t("Loading")}>
						<Skeleton className="h-3.5 w-24" />
					</Row>
				)}
				{data?.length === 0 && <Row label={t("Access")}>{t("None")}</Row>}
				{data?.map((entry) => (
					<Row
						key={`${entry.provider}/${entry.identifier}/${entry.role}`}
						label={t(roles[entry.role] ?? entry.role)}
					>
						<Copy value={entry.identifier}>{entry.name}</Copy>
					</Row>
				))}
			</Group>
		</div>
	);
}

export function InstanceOverview() {
	const t = useT();
	const can = useCan();
	const { instance } = useInstance();
	const { range: chosen, clock } = useUsageView("instance");
	const past = useInstancePast(chosen, instance);
	const range = past?.range ?? chosen;
	const { latest, recent, minutes } = useHistory(instance);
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
	const seen = chosen === timeRanges[0] ? recent : minutes;
	const samples = past ? withDisk(past.points, seen) : seen;
	const readings = metrics.map((metric) => {
		const values = latest && metric.read(latest);
		const value = values?.every((part) => part !== undefined)
			? values.reduce<number>((sum, part) => sum + (part ?? 0), 0)
			: undefined;
		return {
			metric,
			bars: toBars(
				samples.map((point) => ({
					time: point.time,
					values: metric.read(point),
				})),
				range,
			),
			value,
			note: notes[metric.key],
			warming:
				value === undefined &&
				(!latest ||
					(instance.status === "Running" &&
						(metric.key === "cpu" || metric.key === "network"))),
		};
	});
	const addresses = Object.entries(instance.state?.network ?? {})
		.filter(([, device]) => device.type !== "loopback")
		.flatMap(([name, device]) =>
			device.addresses
				.filter((address) => address.scope !== "local")
				.map((address) => ({ name, ...address })),
		);
	const devices = Object.entries(instance.expanded_devices ?? {});
	const ports = devices.filter(([, device]) => isExposed(device));
	const limits = Object.entries(config).filter(([key]) =>
		key.startsWith("limits."),
	);
	const image =
		config["image.description"] ||
		[config["image.os"], config["image.release"]].filter(Boolean).join(" ");
	return (
		<div className="space-y-8">
			<Usage
				key={chosen.label}
				readings={readings}
				range={range}
				clock={clock}
			/>
			{/* Columns fill on their own: a short group never waits for a tall one beside it. */}
			<div className="grid items-start gap-8 lg:grid-cols-2 2xl:grid-cols-3">
				<div className="min-w-0 space-y-8 2xl:contents">
					<div className="min-w-0">
						<Group title={t("Details")}>
							{instance.description && (
								<Row label={t("Description")}>{instance.description}</Row>
							)}
							<Row label={t("Project")}>{instance.project}</Row>
							<Row label={t("Image")}>
								{image && config["volatile.base_image"] ? (
									<Link
										to={"/images" as never}
										search={{ image: config["volatile.base_image"] } as never}
										className="item-link"
									>
										{image}
										<Glyph name="open" />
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
					</div>
					<div className="min-w-0 space-y-8">
						<Group title={t("Limits")}>
							{limits.length ? (
								limits.map(([key, value]) => (
									<Row key={key} label={t(limitNames[key] ?? key.slice(7))}>
										{value}
									</Row>
								))
							) : (
								<Row label={t("Processor and memory")}>{t("Unlimited")}</Row>
							)}
						</Group>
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
						<Group title={t("Exposed ports")}>
							{ports.length ? (
								ports.map(([name, device]) => (
									<Row key={name} label={name}>
										{t("{listen} to {connect}", {
											listen: device.listen,
											connect: device.connect,
										})}
									</Row>
								))
							) : (
								<Row label={t("Ports")}>{t("None")}</Row>
							)}
						</Group>
					</div>
				</div>
				<div className="min-w-0 space-y-8">
					<Devices
						devices={Object.fromEntries(
							devices.filter(([, device]) => !isExposed(device)),
						)}
					/>
					{can("server.edit") && <WhoHasAccess />}
				</div>
			</div>
		</div>
	);
}
