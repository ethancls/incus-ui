// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path, useList } from "@/create/api";
import { useNetworks, usePools } from "@/create/common";
import { Advanced } from "@/create/form";
import { useT } from "@/i18n";
import { AddButton, RemoveButton, Select } from "@/layout/controls";
import { Group, Row } from "@/layout/pairs";
import { useReadOnly } from "@/layout/read-only";
import type { Devices } from "./editing/api.ts";
import { useKeys } from "./editing/keys.ts";
import { ConfigEditor } from "./editing/parts.tsx";
import { Choice, Field, options } from "./editing/ui.tsx";

const sections: Record<string, string> = {
	disk: "disk",
	nic: "nic_*",
	gpu: "gpu_*",
	proxy: "proxy",
	usb: "usb",
	"unix-char": "unix-char-block",
	"unix-block": "unix-char-block",
	"unix-hotplug": "unix-hotplug",
	pci: "pci",
	tpm: "tpm",
	infiniband: "infiniband",
	none: "none",
};

export interface DeviceRow {
	id: number;
	name: string;
	options: Record<string, string>;
}

let lastId = 0;

export const deviceRow = (
	name: string,
	options: Record<string, string>,
): DeviceRow => ({ id: ++lastId, name, options });

export const deviceRows = (devices: Devices | null | undefined) =>
	Object.entries(devices ?? {}).map(([name, options]) =>
		deviceRow(name, options),
	);

/** A copy without the keys left empty. */
const merge = (options: Record<string, string>, next: Record<string, string>) =>
	Object.fromEntries(
		Object.entries({ ...options, ...next }).filter(([, value]) => value !== ""),
	);

const PORT =
	"([1-9]\\d{0,3}|[1-5]\\d{4}|6[0-4]\\d{3}|65[0-4]\\d{2}|655[0-2]\\d|6553[0-5])";

/** Stands for a folder of the server; a pool name cannot hold a slash. */
const FOLDER = "/";

/** One protocol, address and port; ranges, sockets and lists keep the free form. */
const endpoint = (value: string | undefined) => {
	const match = /^(tcp|udp):(.+):(\d*)$/.exec(value ?? "");
	return match
		? { protocol: match[1], address: match[2], port: match[3] }
		: undefined;
};

type Kind = "disk" | "nic" | "proxy";

/** The simple form a device fits, if any. */
function kindOf(options: Record<string, string>): Kind | undefined {
	if (options.type === "disk") return "disk";
	if (options.type === "nic")
		return options.parent || options.nictype ? undefined : "nic";
	if (options.type !== "proxy") return undefined;
	const listen = endpoint(options.listen);
	const connect = endpoint(options.connect);
	return listen && connect && listen.protocol === connect.protocol
		? "proxy"
		: undefined;
}

const simpleKeys: Record<Kind, string[]> = {
	disk: ["type", "pool", "source", "path"],
	nic: ["type", "network"],
	proxy: ["type", "listen", "connect"],
};

const kindLabels = { disk: "Disk", nic: "Network", proxy: "Port" } as const;

interface Volume {
	name: string;
	content_type: string;
}

function DiskFields({
	value,
	project,
	onChange,
}: {
	value: Record<string, string>;
	project: string;
	onChange(next: Record<string, string>): void;
}) {
	const pools = usePools().data;
	const volumes = useList<Volume>(
		value.pool
			? path(["storage-pools", value.pool, "volumes", "custom"], {
					recursion: "1",
					project,
				})
			: undefined,
	).data;
	const root = value.path === "/";
	const poolNames = [
		...new Set([
			...(value.pool ? [value.pool] : []),
			...(pools ?? []).map(({ name }) => name),
		]),
	];
	const volumeNames = [
		...new Set([
			...(value.source ? [value.source] : []),
			...(volumes ?? []).map(({ name }) => name),
		]),
	];
	const block = volumes?.some(
		(item) => item.name === value.source && item.content_type !== "filesystem",
	);
	return (
		<div className="grid gap-3 sm:grid-cols-3">
			<Choice
				label="Storage pool"
				value={value.pool ?? (value.source === undefined ? "" : FOLDER)}
				values={[
					...poolNames.map((name) => ({ value: name, label: name })),
					...(root ? [] : [{ value: FOLDER, label: "Folder on the server" }]),
				]}
				onChange={(pool) => {
					const { pool: _, source: __, ...rest } = value;
					onChange(
						pool === FOLDER ? { ...rest, source: "" } : { ...rest, pool },
					);
				}}
			/>
			{!root &&
				(value.pool ? (
					<Choice
						label="Volume"
						value={value.source ?? ""}
						values={volumeNames}
						onChange={(source) => {
							const chosen = volumes?.find((item) => item.name === source);
							onChange(
								merge(value, {
									source,
									...(chosen &&
										chosen.content_type !== "filesystem" && { path: "" }),
								}),
							);
						}}
					/>
				) : (
					value.source !== undefined && (
						<Field label="Folder path">
							<input
								className="input"
								required
								spellCheck={false}
								value={value.source}
								onChange={(e) => onChange({ ...value, source: e.target.value })}
							/>
						</Field>
					)
				))}
			{!block && (
				<Field label="Mount path">
					<input
						className="input"
						required
						spellCheck={false}
						placeholder="/mnt/data"
						value={value.path ?? ""}
						onChange={(e) => onChange(merge(value, { path: e.target.value }))}
					/>
				</Field>
			)}
		</div>
	);
}

function NetworkFields({
	value,
	project,
	onChange,
}: {
	value: Record<string, string>;
	project: string;
	onChange(next: Record<string, string>): void;
}) {
	const networks = useNetworks(project).data?.filter((item) => item.managed);
	const names = [
		...new Set([
			...(value.network ? [value.network] : []),
			...(networks ?? []).map(({ name }) => name),
		]),
	];
	return (
		<div className="grid gap-3 sm:grid-cols-3">
			<Choice
				label="Network"
				value={value.network ?? ""}
				values={names}
				onChange={(network) => onChange(merge(value, { network }))}
			/>
		</div>
	);
}

function PortFields({
	value,
	onChange,
}: {
	value: Record<string, string>;
	onChange(next: Record<string, string>): void;
}) {
	const t = useT();
	const listen = endpoint(value.listen);
	const connect = endpoint(value.connect);
	if (!listen || !connect) return null;
	const change = (protocol: string, server: string, inside: string) =>
		onChange({
			...value,
			listen: `${protocol}:${listen.address}:${server}`,
			connect: `${protocol}:${connect.address}:${inside}`,
		});
	const port = (
		label: string,
		current: string,
		set: (next: string) => void,
	) => (
		<Field label={label}>
			<input
				className="input"
				required
				inputMode="numeric"
				pattern={PORT}
				title={t("A port from 1 to 65535")}
				value={current}
				// Anything but digits would no longer read as a port and drop this form.
				onChange={(e) => set(e.target.value.replace(/\D/g, ""))}
			/>
		</Field>
	);
	return (
		<div className="grid gap-3 sm:grid-cols-3">
			<Choice
				label="Protocol"
				value={listen.protocol}
				values={["tcp", "udp"]}
				onChange={(next) => change(next, listen.port, connect.port)}
			/>
			{port("Server port", listen.port, (next) =>
				change(listen.protocol, next, connect.port),
			)}
			{port("Instance port", connect.port, (next) =>
				change(listen.protocol, listen.port, next),
			)}
		</div>
	);
}

function DeviceFields({
	device,
	project,
	shared,
	onChange,
}: {
	device: DeviceRow;
	project: string;
	shared: boolean;
	onChange(options: Record<string, string>): void;
}) {
	const t = useT();
	const type = device.options.type ?? "disk";
	const kind = kindOf(device.options);
	const keys = useKeys(`devices:${sections[type] ?? "none"}`);
	const hidden = kind ? simpleKeys[kind] : ["type"];
	const editor = (
		<ConfigEditor
			key={kind ?? "free"}
			label="Options"
			value={device.options}
			keys={keys}
			hidden={(key) => hidden.includes(key)}
			onChange={onChange}
		/>
	);
	if (!kind) return editor;
	return (
		<>
			{kind === "disk" && (
				<DiskFields
					value={device.options}
					project={project}
					onChange={onChange}
				/>
			)}
			{kind === "nic" && (
				<NetworkFields
					value={device.options}
					project={project}
					onChange={onChange}
				/>
			)}
			{kind === "proxy" && (
				<PortFields value={device.options} onChange={onChange} />
			)}
			{kind === "proxy" && shared && device.options.nat !== "true" && (
				<p className="text-[13px] text-muted-foreground">
					{t(
						"For containers only: a virtual machine needs NAT, which is not added here.",
					)}
				</p>
			)}
			<Advanced label="Other options">{editor}</Advanced>
		</>
	);
}

/** The first name of the series that is not taken. */
const free = (stem: string, start: number, taken: string[]) => {
	let index = start;
	while (taken.includes(`${stem}${index}`)) index++;
	return `${stem}${index}`;
};

/** Devices as editable rows, with those a profile brings listed under them. */
export function DeviceList({
	rows,
	onChange,
	project,
	vm = false,
	shared = false,
	inherited = [],
}: {
	rows: DeviceRow[];
	onChange(next: DeviceRow[]): void;
	project: string;
	/** Virtual machines only take proxy devices in NAT mode. */
	vm?: boolean;
	/** Set for a profile, which may serve containers and virtual machines alike. */
	shared?: boolean;
	inherited?: [string, Record<string, string>][];
}) {
	const t = useT();
	const readOnly = useReadOnly();
	const taken = [
		...rows.map(({ name }) => name),
		...inherited.map(([name]) => name),
	];
	const add = (name: string, options: Record<string, string>) =>
		onChange([...rows, deviceRow(name, options)]);
	if (readOnly) {
		const all = [
			...rows.map(({ name, options }) => [name, options] as const),
			...inherited,
		];
		return (
			<Group title={t("Devices")}>
				{all.length ? (
					all.map(([name, { type, ...options }]) => (
						<Row key={name} label={name}>
							{[type, ...Object.values(options)].filter(Boolean).join(" · ")}
						</Row>
					))
				) : (
					<Row label={t("Devices")}>{t("None")}</Row>
				)}
			</Group>
		);
	}
	return (
		<fieldset className="space-y-3">
			<legend className="mb-2 text-sm font-medium">{t("Devices")}</legend>
			{rows.map((device) => {
				const edit = (next: Partial<DeviceRow>) =>
					onChange(
						rows.map((item) =>
							item.id === device.id ? { ...item, ...next } : item,
						),
					);
				const twice = rows.some(
					(other) => other.id !== device.id && other.name === device.name,
				);
				const label = device.name || t("new device");
				const kind = kindOf(device.options);
				return (
					<div key={device.id} className="space-y-3 border-b pb-4">
						<div className="flex items-center gap-2">
							<input
								ref={(input) =>
									input?.setCustomValidity(
										twice ? t("Two devices have this name") : "",
									)
								}
								aria-label={t("Device name")}
								placeholder={t("Name")}
								required
								spellCheck={false}
								className="input field-name min-w-0 flex-1"
								value={device.name}
								onChange={(e) => edit({ name: e.target.value })}
							/>
							{kind ? (
								<span className="w-36 shrink-0 text-[13px] text-muted-foreground max-sm:w-20">
									{t(kindLabels[kind])}
								</span>
							) : (
								<Select
									label={t("Type of {label}", { label: label })}
									className="w-36!"
									value={device.options.type}
									options={options(Object.keys(sections))}
									onChange={(next) =>
										edit({ options: { ...device.options, type: next } })
									}
								/>
							)}
							<RemoveButton
								label={t("Remove {label}", { label: label })}
								onClick={() =>
									onChange(rows.filter((item) => item.id !== device.id))
								}
							/>
						</div>
						{/* A new type brings new suggestions but keeps what was typed. */}
						<DeviceFields
							device={device}
							project={project}
							shared={shared}
							onChange={(next) =>
								edit({ options: { ...next, type: device.options.type } })
							}
						/>
					</div>
				);
			})}
			{inherited.map(([name, device]) => (
				<div
					key={name}
					className="flex items-center justify-between gap-3 text-sm"
				>
					<span className="min-w-0 truncate text-muted-foreground">
						<span className="mr-3 text-foreground">{name}</span>
						{[device.type, device.pool, device.network, device.path]
							.filter(Boolean)
							.join(" · ")}
					</span>
					<button
						type="button"
						className="row h-8 shrink-0 px-3"
						onClick={() => add(name, { ...device })}
					>
						{t("Override")}
					</button>
				</div>
			))}
			<div className="flex flex-wrap gap-x-5">
				<AddButton
					onClick={() =>
						add(free("disk", 1, taken), { type: "disk", path: "" })
					}
				>
					{t("Disk")}
				</AddButton>
				<AddButton onClick={() => add(free("eth", 0, taken), { type: "nic" })}>
					{t("Network")}
				</AddButton>
				<AddButton
					onClick={() =>
						add(free("port", 1, taken), {
							type: "proxy",
							listen: "tcp:0.0.0.0:",
							connect: vm ? "tcp:0.0.0.0:" : "tcp:127.0.0.1:",
							...(vm && { nat: "true" }),
						})
					}
				>
					{t("Expose a port")}
				</AddButton>
				<AddButton onClick={() => add("", { type: "gpu" })}>
					{t("Other device")}
				</AddButton>
			</div>
		</fieldset>
	);
}

export function DevicesEditor({
	value,
	onChange,
	project,
}: {
	value: Devices | null | undefined;
	onChange(next: Devices): void;
	project: string;
}) {
	const [rows, setRows] = useState(() => deviceRows(value));
	return (
		<DeviceList
			rows={rows}
			project={project}
			shared
			onChange={(next) => {
				setRows(next);
				onChange(
					Object.fromEntries(next.map(({ name, options }) => [name, options])),
				);
			}}
		/>
	);
}
