// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { TargetSelect } from "@/cluster/location";
import { Checkbox, Select, type SelectOption } from "@/layout/controls";
import {
	type InstanceDetail,
	type InstanceId,
	instancePath,
	json,
	list,
	run,
} from "./api.ts";
import { Dialog, Field } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

export type ManageKind = "rename" | "copy" | "move" | "rebuild" | "delete";

type Named = { name: string };
type Image = {
	fingerprint: string;
	type: string;
	aliases: Named[] | null;
	properties: Record<string, string> | null;
};

export function ManageDialog({
	kind,
	instance,
	onClose,
	onChanged,
	onMoved,
	onDeleted,
}: {
	kind: ManageKind;
	instance: InstanceDetail;
	onClose(): void;
	onChanged(): void;
	onMoved(target: InstanceId): void;
	onDeleted(): void;
}) {
	const { name, project } = instance;
	const choices = useLoad(`${kind}:${project}`, async (signal) => {
		if (kind === "copy" || kind === "move") {
			const [projects, pools] = await Promise.all([
				list<Named>("/1.0/projects?recursion=1", signal),
				list<Named>("/1.0/storage-pools?recursion=1", signal),
			]);
			return { projects, pools, images: [] as Image[] };
		}
		const images =
			kind === "rebuild"
				? await list<Image>(
						`/1.0/images?recursion=1&project=${encodeURIComponent(project)}`,
						signal,
					)
				: [];
		return {
			projects: [],
			pools: [],
			images: images.filter((image) => image.type === instance.type),
		};
	});
	const root = Object.entries(instance.expanded_devices ?? {}).find(
		([, device]) => device.type === "disk" && device.path === "/",
	);
	const select = (
		label: string,
		field: string,
		options: SelectOption[],
		value: string,
	) => (
		<div>
			<span className="mb-1 block text-[13px] text-muted-foreground">
				{label}
			</span>
			<Select
				key={options.length}
				label={label}
				name={field}
				placeholder={options.find((option) => !option.value)?.label}
				defaultValue={value}
				options={options}
			/>
		</div>
	);
	const projects = (choices.data?.projects ?? [{ name: project }]).map(
		({ name }) => ({ value: name, label: name }),
	);
	const pools = [
		{ value: "", label: "Same pool" },
		...(choices.data?.pools ?? []).map(({ name }) => ({
			value: name,
			label: name,
		})),
	];
	const images = [
		...(choices.data?.images ?? []).map((image) => ({
			value: image.fingerprint,
			label:
				image.aliases?.[0]?.name ||
				image.properties?.description ||
				image.fingerprint.slice(0, 12),
		})),
		{ value: "", label: "Empty disk" },
	];

	if (kind === "rename")
		return (
			<Dialog
				title={`Rename ${name}`}
				submit="Rename"
				onClose={onClose}
				onSubmit={async (data) => {
					const next = String(data.get("name"));
					if (next === name) return;
					await run(instancePath(instance), json("POST", { name: next }));
					onMoved({ project, name: next });
				}}
			>
				<Field label="Name">
					<input name="name" required defaultValue={name} className="input" />
				</Field>
			</Dialog>
		);

	if (kind === "copy")
		return (
			<Dialog
				title={`Copy ${name}`}
				submit="Copy"
				onClose={onClose}
				onSubmit={async (data) => {
					const next = String(data.get("name"));
					const target = String(data.get("project"));
					const pool = String(data.get("pool"));
					await run(
						`/1.0/instances?project=${encodeURIComponent(target)}`,
						json("POST", {
							name: next,
							architecture: instance.architecture,
							config: Object.fromEntries(
								Object.entries(instance.config).filter(
									([key]) =>
										!key.startsWith("volatile.") ||
										key === "volatile.base_image",
								),
							),
							devices:
								pool && root
									? { ...instance.devices, [root[0]]: { ...root[1], pool } }
									: instance.devices,
							profiles: instance.profiles,
							description: instance.description,
							ephemeral: instance.ephemeral,
							source: {
								type: "copy",
								source: name,
								project,
								instance_only: !data.get("snapshots"),
							},
						}),
					);
					onMoved({ project: target, name: next });
				}}
			>
				<Field label="Name">
					<input
						name="name"
						required
						defaultValue={`${name}-copy`}
						className="input"
					/>
				</Field>
				{select("Project", "project", projects, project)}
				{select("Storage pool", "pool", pools, "")}
				<Checkbox name="snapshots" label="Include snapshots" defaultChecked />
				{choices.error && <p role="alert">{choices.error}</p>}
			</Dialog>
		);

	if (kind === "move")
		return (
			<Dialog
				title={`Move ${name}`}
				submit="Move"
				onClose={onClose}
				onSubmit={async (data) => {
					const target = String(data.get("project"));
					const pool = String(data.get("pool"));
					const member = String(data.get("target") ?? "");
					if (target === project && !pool && !member)
						throw new Error("Choose another destination.");
					await run(
						instancePath(
							instance,
							member ? `?target=${encodeURIComponent(member)}` : "",
						),
						json("POST", {
							name,
							migration: true,
							...(member && { live: instance.status === "Running" }),
							...(target !== project && { project: target }),
							...(pool && { pool }),
						}),
					);
					onMoved({ project: target, name });
					onChanged();
				}}
			>
				{select("Project", "project", projects, project)}
				{select("Storage pool", "pool", pools, "")}
				<TargetSelect />
				{choices.error && <p role="alert">{choices.error}</p>}
			</Dialog>
		);

	if (kind === "rebuild")
		return (
			<Dialog
				title={`Rebuild ${name}`}
				submit="Rebuild"
				danger
				onClose={onClose}
				onSubmit={async (data) => {
					const fingerprint = String(data.get("image"));
					await run(
						instancePath(instance, "/rebuild"),
						json("POST", {
							source: fingerprint
								? { type: "image", fingerprint }
								: { type: "none" },
						}),
					);
					onChanged();
				}}
			>
				{choices.data &&
					select("Image", "image", images, images[0]?.value ?? "")}
				<p className="text-muted-foreground">
					The root disk is erased. This cannot be undone.
				</p>
				{choices.error && <p role="alert">{choices.error}</p>}
			</Dialog>
		);

	return (
		<Dialog
			title={`Delete ${name}?`}
			submit="Delete"
			danger
			onClose={onClose}
			onSubmit={async () => {
				await run(instancePath(instance), { method: "DELETE" });
				onDeleted();
			}}
		>
			<p className="text-muted-foreground">
				Its disk and snapshots go with it. This cannot be undone.
			</p>
		</Dialog>
	);
}
