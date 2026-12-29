// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { AddButton, Info, RemoveButton, Select } from "@/layout/controls";
import { UnsavedGuard } from "@/layout/unsaved";
import { request } from "@/monitoring/api";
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

type Pair = { id: number; key: string; value: string };
type Device = { id: number; name: string; options: string };

interface Draft {
	description: string;
	/** Common keys with their own field; empty means not set. */
	keys: Record<string, string>;
	disk: string;
	config: Pair[];
	devices: Device[];
	profiles: string[];
}

let lastId = 0;
const newId = () => ++lastId;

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
		label: "Processor",
		section: "Limits",
	},
	{
		key: "limits.memory",
		group: "resource-limits",
		label: "Memory",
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
	{
		key: "snapshots.schedule",
		group: "snapshots",
		label: "Snapshot schedule",
		section: "Options",
	},
	{
		key: "snapshots.expiry",
		group: "snapshots",
		label: "Snapshot lifetime",
		section: "Options",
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
	if (!doc?.shortdesc) return null;
	const long = plain(doc.longdesc).trim();
	return (
		<Info
			about={label}
			page={`reference/instance_options/#instance-${group}:${name}`}
		>
			<p className="text-foreground">{plain(doc.shortdesc)}</p>
			{long && long.length < 320 && <p className="mt-1">{long}</p>}
			{doc.defaultdesc && (
				<p className="mt-1">Default: {plain(doc.defaultdesc)}</p>
			)}
			<p className="mt-1 font-mono text-xs">{name}</p>
		</Info>
	);
}

const rootOf = (devices: Devices | undefined) =>
	Object.entries(devices ?? {}).find(
		([, device]) => device.type === "disk" && device.path === "/",
	);

const toOptions = (device: Record<string, string>) =>
	Object.entries(device)
		.map(([key, value]) => `${key}=${value}`)
		.join("\n");

function fromOptions(name: string, text: string): Record<string, string> {
	return Object.fromEntries(
		text
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean)
			.map((line) => {
				const at = line.indexOf("=");
				if (at < 1) throw new Error(`${name}: "${line}" is not key=value.`);
				return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
			}),
	);
}

const draftOf = (instance: InstanceDetail): Draft => ({
	description: instance.description,
	keys: Object.fromEntries(
		commonFor(instance.type).map(({ key }) => [
			key,
			instance.config[key] ?? "",
		]),
	),
	disk: rootOf(instance.devices)?.[1].size ?? "",
	config: Object.entries(instance.config)
		.filter(
			([key]) =>
				!managed(key) &&
				!commonFor(instance.type).some((item) => item.key === key),
		)
		.map(([key, value]) => ({ id: newId(), key, value })),
	devices: Object.entries(instance.devices).map(([name, device]) => ({
		id: newId(),
		name,
		options: toOptions(device),
	})),
	profiles: instance.profiles,
});

function definitionOf(instance: InstanceDetail, draft: Draft) {
	const config = Object.fromEntries(
		Object.entries(instance.config).filter(([key]) => managed(key)),
	);
	for (const { key, value } of draft.config) {
		const name = key.trim();
		if (!name) continue;
		if (name in config || name in draft.keys)
			throw new Error(`${name} is set twice or managed by Incus.`);
		config[name] = value;
	}
	for (const [key, value] of Object.entries(draft.keys))
		if (value.trim()) config[key] = value.trim();

	const devices: Devices = {};
	for (const { name, options } of draft.devices) {
		const label = name.trim();
		if (!label) throw new Error("Every device needs a name.");
		if (devices[label]) throw new Error(`Two devices are named ${label}.`);
		devices[label] = fromOptions(label, options);
	}
	const size = draft.disk.trim();
	const local = rootOf(devices);
	if (local) {
		if (size) local[1].size = size;
		else if (rootOf(instance.devices)?.[1].size) delete local[1].size;
	} else if (size) {
		// The root disk comes from a profile, so a size needs a local copy.
		const inherited = rootOf(instance.expanded_devices);
		if (!inherited) throw new Error("This instance has no root disk.");
		const { name: _, ...device } = inherited[1];
		devices[inherited[0]] = { ...device, size };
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
	config: config.map(({ key, value }) => [key, value]),
	devices: devices.map(({ name, options }) => [name, options]),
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
	const [draft, setDraft] = useState(() => draftOf(instance));
	const [saving, setSaving] = useState(false);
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
				"The description changed since this form was opened. Reload to see it.",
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
	const field = (item: (typeof common)[number]) => {
		const { key, label, group, bool } = item;
		const fallback = fromProfile(key);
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
								? `From profile: ${fallback === "true" ? "Yes" : "No"}`
								: "Default"
						}
						value={draft.keys[key]}
						onChange={(value) => setKey(key, value)}
						options={[
							{
								value: "",
								label: fallback
									? `From profile: ${fallback === "true" ? "Yes" : "No"}`
									: "Default",
							},
							{ value: "true", label: "Yes" },
							{ value: "false", label: "No" },
						]}
					/>
				) : (
					<input
						aria-label={label}
						className="input"
						value={draft.keys[key]}
						placeholder={fallback || "Not set"}
						onChange={(event) => setKey(key, event.target.value)}
					/>
				)}
			</div>
		);
	};
	const fields = commonFor(instance.type);

	return (
		<>
			<UnsavedGuard dirty={dirty} onSave={saveForGuard} />
			<form
				className="max-w-4xl space-y-8"
				onSubmit={(event) => {
					event.preventDefault();
					void save();
				}}
			>
				<Field label="Description">
					<input
						className="input"
						value={draft.description}
						onChange={(event) => change({ description: event.target.value })}
					/>
				</Field>

				<fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<legend className="mb-2 text-sm font-medium">Limits</legend>
					{fields.filter((item) => item.section === "Limits").map(field)}
					<div className="min-w-0">
						<div className="mb-1 flex h-5 items-center text-[13px] text-muted-foreground">
							Root disk size
						</div>
						<input
							aria-label="Root disk size"
							className="input"
							value={draft.disk}
							placeholder={
								rootOf(instance.expanded_devices)?.[1].size || "Not set"
							}
							onChange={(event) => change({ disk: event.target.value })}
						/>
					</div>
				</fieldset>

				<fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
					<legend className="mb-2 text-sm font-medium">Options</legend>
					{fields.filter((item) => item.section === "Options").map(field)}
				</fieldset>

				<fieldset className="space-y-2">
					<legend className="mb-2 text-sm font-medium">Profiles</legend>
					{draft.profiles.map((name) => (
						<div
							key={name}
							className="flex items-center justify-between gap-3 text-sm"
						>
							<span className="truncate">{name}</span>
							<RemoveButton
								label={`Remove profile ${name}`}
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
							label="Add profile"
							placeholder="Add profile"
							className="max-w-56"
							options={unused.map(({ name }) => ({ value: name, label: name }))}
							onChange={(name) =>
								change({ profiles: [...draft.profiles, name] })
							}
						/>
					)}
					{profiles.error && <Failure>{profiles.error}</Failure>}
				</fieldset>

				<fieldset className="space-y-2">
					<legend className="mb-2 text-sm font-medium">
						Configuration keys
					</legend>
					{draft.config.map((pair) => {
						const edit = (next: Partial<Pair>) =>
							change({
								config: draft.config.map((item) =>
									item.id === pair.id ? { ...item, ...next } : item,
								),
							});
						return (
							<div key={pair.id} className="flex items-start gap-2">
								<div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
									<input
										aria-label="Key"
										placeholder="Key"
										className="input font-mono"
										value={pair.key}
										onChange={(event) => edit({ key: event.target.value })}
									/>
									<textarea
										aria-label={`Value of ${pair.key || "new key"}`}
										placeholder="Value"
										className="input font-mono"
										rows={1}
										value={pair.value}
										onChange={(event) => edit({ value: event.target.value })}
									/>
								</div>
								<RemoveButton
									label={`Remove ${pair.key || "key"}`}
									onClick={() =>
										change({
											config: draft.config.filter(
												(item) => item.id !== pair.id,
											),
										})
									}
								/>
							</div>
						);
					})}
					<AddButton
						onClick={() =>
							change({
								config: [...draft.config, { id: newId(), key: "", value: "" }],
							})
						}
					>
						Key
					</AddButton>
				</fieldset>

				<fieldset className="space-y-3">
					<legend className="mb-2 text-sm font-medium">Devices</legend>
					{draft.devices.map((device) => {
						const edit = (next: Partial<Device>) =>
							change({
								devices: draft.devices.map((item) =>
									item.id === device.id ? { ...item, ...next } : item,
								),
							});
						return (
							<div key={device.id} className="flex items-start gap-2">
								<div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
									<input
										aria-label="Device name"
										placeholder="Name"
										className="input"
										value={device.name}
										onChange={(event) => edit({ name: event.target.value })}
									/>
									<textarea
										aria-label={`Options of ${device.name || "new device"}`}
										placeholder={"type=disk\nsource=/path\npath=/mnt"}
										className="input font-mono"
										rows={1}
										value={device.options}
										onChange={(event) => edit({ options: event.target.value })}
									/>
								</div>
								<RemoveButton
									label={`Remove ${device.name || "device"}`}
									onClick={() =>
										change({
											devices: draft.devices.filter(
												(item) => item.id !== device.id,
											),
										})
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
								onClick={() => {
									const { name: _, ...options } = device;
									change({
										devices: [
											...draft.devices,
											{ id: newId(), name, options: toOptions(options) },
										],
									});
								}}
							>
								Override
							</button>
						</div>
					))}
					<AddButton
						onClick={() =>
							change({
								devices: [
									...draft.devices,
									{ id: newId(), name: "", options: "" },
								],
							})
						}
					>
						Device
					</AddButton>
				</fieldset>

				{(dirty || error) && (
					<div className="sticky bottom-0 space-y-3 bg-background py-3">
						{error && <Failure>{error}</Failure>}
						<div className="flex justify-end gap-2">
							<button type="button" className="control" onClick={onReload}>
								Discard
							</button>
							<button
								type="submit"
								className="control primary disabled:opacity-40"
								disabled={!dirty || saving}
							>
								{saving ? "Saving" : "Save"}
							</button>
						</div>
					</div>
				)}
			</form>
		</>
	);
}

export function InstanceConfiguration() {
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
