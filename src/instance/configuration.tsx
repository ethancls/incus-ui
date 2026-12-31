// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { LowLevel } from "@/cluster/low-level/low-level";
import { Advanced } from "@/create/form";
import { translate, useT } from "@/i18n";
import { Info, RemoveButton, Select } from "@/layout/controls";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { type HostResources, readResources, request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import {
	DeviceList,
	type DeviceRow,
	deviceRows,
} from "@/resources/devices-editor.tsx";
import type { Config } from "@/resources/editing/api.ts";
import { useKeys } from "@/resources/editing/keys.ts";
import { ConfigEditor } from "@/resources/editing/parts.tsx";
import {
	type Devices,
	type InstanceDetail,
	instancePath,
	json,
	list,
	message,
	readDefinition,
	run,
} from "./api.ts";
import { useInstance } from "./context.ts";
import { Failure, Field, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Draft {
	description: string;
	/** Common keys with their own field; empty means not set. */
	keys: Record<string, string>;
	disk: string;
	config: Config;
	devices: DeviceRow[];
	profiles: string[];
}

/** Keys Incus manages itself, kept as they are on save. */
const managed = (key: string) =>
	key.startsWith("volatile.") || key.startsWith("image.");
type Only = "container" | "virtual-machine";

/** Keys edited by name, with the section of the Incus documentation that describes them. */
const common: {
	key: string;
	group: string;
	label: string;
	section: "Limits" | "Options";
	bool?: boolean;
	only?: Only;
}[] = [
	{
		key: "limits.cpu",
		group: "resource-limits",
		label: "Processor threads",
		section: "Limits",
	},
	{
		key: "limits.memory",
		group: "resource-limits",
		label: "Memory (GiB)",
		section: "Limits",
	},
	{
		key: "limits.processes",
		group: "resource-limits",
		label: "Processes",
		section: "Limits",
		only: "container",
	},
	{
		key: "boot.autostart",
		group: "boot",
		label: "Start with the server",
		section: "Options",
		bool: true,
	},
	{
		key: "boot.autostart.priority",
		group: "boot",
		label: "Start priority",
		section: "Options",
	},
	{
		key: "security.nesting",
		group: "security",
		label: "Nesting",
		section: "Options",
		bool: true,
	},
	{
		key: "security.privileged",
		group: "security",
		label: "Privileged",
		section: "Options",
		bool: true,
		only: "container",
	},
	{
		key: "security.secureboot",
		group: "security",
		label: "Secure boot",
		section: "Options",
		bool: true,
		only: "virtual-machine",
	},
];
const commonFor = (type: Only) =>
	common.filter((item) => !item.only || item.only === type);

type KeyDoc = { shortdesc?: string; longdesc?: string; defaultdesc?: string };
type Metadata = {
	configs: {
		instance: Record<string, { keys: Record<string, KeyDoc>[] }>;
	};
};

/** Incus writes documentation markup that only its own site renders. */
const plain = (text = "") =>
	text
		.replace(/\{[\w:-]+\}`([^`<]+?)(\s*<[^`]*>)?`/g, "$1")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replaceAll("`", "");

/** Drops a default stated in the prose when the default block shows it. */
const withoutDefault = (text: string, shown: boolean) =>
	shown
		? text.replace(/\s*\bDefault:\s*[\s\S]*?(?:\.(?=\s|$|\))|$)/gi, "").trim()
		: text.trim();

function KeyInfo({
	label,
	name,
	group,
	doc,
}: {
	label: string;
	name: string;
	group: string;
	doc?: KeyDoc;
}) {
	const t = useT();
	if (!doc?.shortdesc) return null;
	const fallback = doc.defaultdesc ? plain(doc.defaultdesc).trim() : "";
	const short = withoutDefault(plain(doc.shortdesc), !!fallback);
	const long = withoutDefault(plain(doc.longdesc), !!fallback);
	return (
		<Info
			about={label}
			page={`reference/instance_options/#instance-${group}:${name}`}
		>
			{short && <p className="text-foreground">{short}</p>}
			{long && long.length < 320 && <p className="mt-1">{long}</p>}
			{fallback ? (
				<div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg bg-muted/60 px-2.5 py-1.5">
					<span className="text-xs font-medium text-foreground">
						{t("Default")}
					</span>
					<span className="min-w-0 font-mono text-xs leading-5 break-words text-foreground">
						{name} <span className="text-muted-foreground">=</span> {fallback}
					</span>
				</div>
			) : (
				<p className="mt-1 font-mono text-xs">{name}</p>
			)}
		</Info>
	);
}

const SIZE_UNITS: Record<string, number> = {
	b: 1,
	kib: 1024,
	mib: 1024 ** 2,
	gib: 1024 ** 3,
	tib: 1024 ** 4,
	kb: 1000,
	mb: 1000 ** 2,
	gb: 1000 ** 3,
	tb: 1000 ** 4,
};

const sizeMatch = (value: string) =>
	/^([0-9]+(?:\.[0-9]*)?|\.[0-9]+)\s*(b|kib|mib|gib|tib|kb|mb|gb|tb)?$/i.exec(
		value.trim(),
	);

/** A size in GiB for the form, which shows the same fields as creation. */
const toGib = (value: string) => {
	const text = value.trim();
	if (!text) return "";
	const match = sizeMatch(text);
	if (!match) return text;
	const unit = (match[2] ?? "gib").toLowerCase();
	const bytes = Number(match[1]) * (SIZE_UNITS[unit] ?? 1024 ** 3);
	return String(Number((bytes / 1024 ** 3).toFixed(3)));
};

const fromGib = (value: string) => {
	const text = value.trim();
	if (!text) return "";
	return /^[0-9]+(?:\.[0-9]*)?$|^\.[0-9]+$/.test(text) ? `${text}GiB` : text;
};

const rootOf = (devices: Devices | undefined) =>
	Object.entries(devices ?? {}).find(
		([, device]) => device.type === "disk" && device.path === "/",
	);

const draftOf = (instance: InstanceDetail): Draft => ({
	description: instance.description,
	keys: Object.fromEntries(
		commonFor(instance.type).map(({ key }) => [
			key,
			key === "limits.memory"
				? toGib(instance.config[key] ?? "")
				: (instance.config[key] ?? ""),
		]),
	),
	disk: toGib(rootOf(instance.devices)?.[1].size ?? ""),
	config: Object.fromEntries(
		Object.entries(instance.config).filter(
			([key]) =>
				!managed(key) &&
				!commonFor(instance.type).some((item) => item.key === key),
		),
	),
	devices: deviceRows(instance.devices),
	profiles: instance.profiles,
});

function definitionOf(instance: InstanceDetail, draft: Draft) {
	const config = Object.fromEntries(
		Object.entries(instance.config).filter(([key]) => managed(key)),
	);
	for (const [rawKey, value] of Object.entries(draft.config)) {
		const name = rawKey.trim();
		if (!name) continue;
		if (name in config || name in draft.keys)
			throw new Error(
				translate("{name} is set twice or managed by Incus.", { name: name }),
			);
		config[name] = value;
	}
	for (const [key, value] of Object.entries(draft.keys)) {
		const trimmed = value.trim();
		if (!trimmed) continue;
		config[key] = key === "limits.memory" ? fromGib(trimmed) : trimmed;
	}

	const devices: Devices = {};
	for (const { name, options } of draft.devices) {
		const label = name.trim();
		if (!label) throw new Error(translate("Every device needs a name."));
		if (devices[label])
			throw new Error(
				translate("Two devices are named {label}.", { label: label }),
			);
		devices[label] = { ...options };
	}
	const size = draft.disk.trim();
	const local = rootOf(devices);
	if (local) {
		if (size) local[1].size = fromGib(size);
		else if (rootOf(instance.devices)?.[1].size) delete local[1].size;
	} else if (size) {
		// The root disk comes from a profile, so a size needs a local copy.
		const inherited = rootOf(instance.expanded_devices);
		if (!inherited)
			throw new Error(translate("This instance has no root disk."));
		const { name: _, ...device } = inherited[1];
		devices[inherited[0]] = { ...device, size: fromGib(size) };
	}
	return {
		architecture: instance.architecture,
		description: draft.description,
		ephemeral: instance.ephemeral,
		stateful: instance.stateful,
		profiles: draft.profiles,
		config,
		devices,
	};
}

/** The draft without the row ids, so an undone change leaves nothing to save. */
const content = ({ config, devices, ...draft }: Draft) => ({
	...draft,
	config,
	devices: devices.map(({ name, options }) => [
		name,
		Object.entries(options).sort(([a], [b]) => a.localeCompare(b)),
	]),
});

function Form({
	instance,
	etag,
	onSaved,
	onReload,
}: {
	instance: InstanceDetail;
	etag: string;
	onSaved(): void;
	onReload(): void;
}) {
	const t = useT();
	const [draft, setDraft] = useState(() => draftOf(instance));
	const [saving, setSaving] = useState(false);
	const form = useRef<HTMLFormElement>(null);
	const [error, setError] = useState<string>();
	const profiles = useLoad(`profiles:${instance.project}`, (signal) =>
		list<{ name: string }>(
			`/1.0/profiles?recursion=1&project=${encodeURIComponent(instance.project)}`,
			signal,
		),
	);
	const change = (next: Partial<Draft>) => {
		setDraft((current) => ({ ...current, ...next }));
	};
	const [initial] = useState(() => JSON.stringify(content(draft)));
	const dirty = JSON.stringify(content(draft)) !== initial;
	useSaveShortcut(form, dirty && !saving);
	const host = useLoad<HostResources>("resources", readResources).data;
	const rootPool = rootOf(instance.expanded_devices)?.[1].pool;
	const poolTotal = useLoad("pool-total", async (signal) => {
		if (!rootPool) return undefined;
		const { metadata } = await request<{ space: { total: number } }>(
			`/1.0/storage-pools/${encodeURIComponent(rootPool)}/resources`,
			{ signal },
		);
		return metadata.space.total;
	}).data;
	const instanceKeys = useKeys("instance");
	const commonKeys = new Set(commonFor(instance.type).map(({ key }) => key));
	const metadata = useLoad("metadata", async (signal) => {
		const { metadata } = await request<Metadata>(
			"/1.0/metadata/configuration",
			{ signal },
		);
		return Object.fromEntries(
			Object.values(metadata.configs.instance).flatMap((group) =>
				group.keys.flatMap((item) => Object.entries(item)),
			),
		);
	});
	const persist = async () => {
		const init = json("PUT", definitionOf(instance, draft));
		// Incus leaves the description out of the ETag.
		const current = await readDefinition(instance);
		if (current.instance.description !== instance.description)
			throw new Error(
				t(
					"The description changed since this form was opened. Reload to see it.",
				),
			);
		await run(instancePath(instance), {
			...init,
			headers: { "Content-Type": "application/json", "If-Match": etag },
		});
	};
	const save = async () => {
		setSaving(true);
		setError(undefined);
		try {
			await persist();
			onSaved();
		} catch (cause) {
			setError(message(cause));
			setSaving(false);
		}
	};
	const saveForGuard = async () => {
		try {
			await persist();
			onSaved();
			return true;
		} catch (cause) {
			setError(message(cause));
			throw cause;
		}
	};
	const inherited = Object.entries(instance.expanded_devices ?? {}).filter(
		([name]) => !draft.devices.some((device) => device.name === name),
	);
	const unused = (profiles.data ?? []).filter(
		({ name }) => !draft.profiles.includes(name),
	);
	const fromProfile = (name: string) =>
		(!instance.config[name] && instance.expanded_config[name]) || "";
	const setKey = (key: string, value: string) =>
		change({ keys: { ...draft.keys, [key]: value } });
	const limitHint = (key: string) => {
		if (key === "limits.cpu" && host)
			return t("Server total: {value}", {
				value: t("{total} threads", { total: host.cpu.total }),
			});
		if (key === "limits.memory" && host)
			return t("Server total: {value}", {
				value: formatBytes(host.memory.total),
			});
		return undefined;
	};
	const field = (item: (typeof common)[number]) => {
		const { key, label: rawLabel, group, bool } = item;
		const label = t(rawLabel);
		const fallback =
			key === "limits.memory" ? toGib(fromProfile(key)) : fromProfile(key);
		const numeric = key === "limits.cpu" || key === "limits.memory";
		const hint = limitHint(key);
		return (
			<div key={key} className="min-w-0">
				<div className="mb-1 flex h-5 items-center gap-1 text-[13px] text-muted-foreground">
					{label}
					<KeyInfo
						label={label}
						name={key}
						group={group}
						doc={metadata.data?.[key]}
					/>
				</div>
				{bool ? (
					<Select
						label={label}
						placeholder={
							fallback
								? t("From profile: {value}", {
										value: fallback === "true" ? t("Yes") : t("No"),
									})
								: t("Default")
						}
						value={draft.keys[key]}
						onChange={(value) => setKey(key, value)}
						options={[
							{
								value: "",
								label: fallback
									? t("From profile: {value}", {
											value: fallback === "true" ? t("Yes") : t("No"),
										})
									: t("Default"),
							},
							{ value: "true", label: t("Yes") },
							{ value: "false", label: t("No") },
						]}
					/>
				) : (
					<>
						<input
							aria-label={label}
							className="input"
							inputMode={
								numeric
									? key === "limits.memory"
										? "decimal"
										: "numeric"
									: undefined
							}
							value={draft.keys[key]}
							placeholder={fallback || t("Not set")}
							onChange={(event) => setKey(key, event.target.value)}
						/>
						{hint && (
							<p className="mt-1 text-xs text-muted-foreground tabular-nums">
								{hint}
							</p>
						)}
					</>
				)}
			</div>
		);
	};
	const fields = commonFor(instance.type);

	return (
		<>
			<UnsavedGuard dirty={dirty} onSave={saveForGuard} />
			<form
				ref={form}
				className="space-y-8"
				onSubmit={(event) => {
					event.preventDefault();
					void save();
				}}
			>
				<Field label={t("Description")}>
					<input
						className="input"
						value={draft.description}
						onChange={(event) => change({ description: event.target.value })}
					/>
				</Field>

				<fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<legend className="mb-2 text-sm font-medium">{t("Limits")}</legend>
					{fields.filter((item) => item.section === "Limits").map(field)}
					<div className="min-w-0">
						<div className="mb-1 flex h-5 items-center text-[13px] text-muted-foreground">
							{t("Root disk (GiB)")}
						</div>
						<input
							aria-label={t("Root disk (GiB)")}
							className="input"
							inputMode="decimal"
							value={draft.disk}
							placeholder={
								toGib(rootOf(instance.expanded_devices)?.[1].size ?? "") ||
								t("Not set")
							}
							onChange={(event) => change({ disk: event.target.value })}
						/>
						{poolTotal !== undefined && (
							<p className="mt-1 text-xs text-muted-foreground tabular-nums">
								{t("Server total: {value}", {
									value: formatBytes(poolTotal),
								})}
							</p>
						)}
					</div>
				</fieldset>

				<fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<legend className="mb-2 text-sm font-medium">{t("Options")}</legend>
					{fields.filter((item) => item.section === "Options").map(field)}
				</fieldset>

				<fieldset className="space-y-2">
					<legend className="mb-2 text-sm font-medium">{t("Profiles")}</legend>
					{draft.profiles.map((name) => (
						<div
							key={name}
							className="flex items-center justify-between gap-3 text-sm"
						>
							<span className="truncate">{name}</span>
							<RemoveButton
								label={t("Remove profile {name}", { name: name })}
								onClick={() =>
									change({
										profiles: draft.profiles.filter((item) => item !== name),
									})
								}
							/>
						</div>
					))}
					{unused.length > 0 && (
						<Select
							// A new key clears the choice once it has been added.
							key={draft.profiles.join()}
							label={t("Add profile")}
							placeholder={t("Add profile")}
							className="max-w-56"
							options={unused.map(({ name }) => ({ value: name, label: name }))}
							onChange={(name) =>
								change({ profiles: [...draft.profiles, name] })
							}
						/>
					)}
					{profiles.error && <Failure>{profiles.error}</Failure>}
				</fieldset>

				<ConfigEditor
					label={t("Configuration keys")}
					value={draft.config}
					keys={instanceKeys.filter(({ name }) => !commonKeys.has(name))}
					onChange={(config) => change({ config })}
				/>

				<DeviceList
					rows={draft.devices}
					project={instance.project}
					vm={instance.type === "virtual-machine"}
					inherited={inherited}
					onChange={(devices) => change({ devices })}
				/>

				{(dirty || error) && (
					<div className="sticky bottom-0 space-y-3 bg-background py-3">
						{error && <Failure>{error}</Failure>}
						<div className="flex justify-end gap-2">
							<button type="button" className="control" onClick={onReload}>
								{t("Discard")}
							</button>
							<button
								type="submit"
								className="control primary disabled:opacity-40"
								disabled={!dirty || saving}
								aria-busy={saving}
							>
								<BusyLabel busy={saving}>{t("Save")}</BusyLabel>
								<SaveKey />
							</button>
						</div>
					</div>
				)}
			</form>
		</>
	);
}

function Definition() {
	const { instance, refresh } = useInstance();
	const [turn, setTurn] = useState(0);
	// Read once: the form keeps the ETag of exactly what it shows.
	const definition = useLoad(
		`${instance.project}/${instance.name}/${turn}`,
		(signal) => readDefinition(instance, signal),
	);
	if (definition.error) return <Failure>{definition.error}</Failure>;
	if (!definition.data) return <Lines />;
	const reload = () => {
		setTurn(turn + 1);
		refresh();
	};
	return (
		<Form
			key={definition.data.etag + turn}
			instance={definition.data.instance}
			etag={definition.data.etag}
			onSaved={reload}
			onReload={reload}
		/>
	);
}

export function InstanceConfiguration() {
	const { instance } = useInstance();
	// The address the former Advanced tab leads to.
	const { hash } = useLocation();
	const wanted = hash === "advanced";
	const advanced = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (wanted) advanced.current?.scrollIntoView?.({ block: "nearest" });
	}, [wanted]);
	return (
		<div className="space-y-8">
			<Definition />
			<div ref={advanced} className="text-sm">
				<Advanced defaultOpen={wanted}>
					<LowLevel instance={instance} />
				</Advanced>
			</div>
		</div>
	);
}
