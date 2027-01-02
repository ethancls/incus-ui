// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { TargetSelect } from "@/cluster/location";
import { useT } from "@/i18n";
import {
	Checkbox,
	ConfirmDialog,
	Select,
	type SelectOption,
} from "@/layout/controls";
import { CopyIcon, MoveIcon, RebuildIcon } from "@/layout/icons";
import { handOver } from "@/layout/task";
import {
	type InstanceDetail,
	type InstanceId,
	instancePath,
	json,
	list,
	run,
} from "./api.ts";
import { DrawerForm, Field } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

export type ManageKind = "rename" | "copy" | "move" | "rebuild" | "delete";

const emptyDisk = "none";

/** The page of an instance. */
const pagePath = ({ project, name }: InstanceId) =>
	`/instances/${encodeURIComponent(project)}/${encodeURIComponent(name)}`;

type Named = { name: string };
type Image = {
	fingerprint: string;
	type: string;
	aliases: Named[] | null;
	properties: Record<string, string> | null;
};

function SelectField({
	label,
	options,
	placeholder,
	value,
	onChange,
}: {
	label: string;
	options: SelectOption[];
	placeholder?: string;
	value: string;
	onChange(value: string): void;
}) {
	return (
		<div>
			<span className="mb-1 block text-[13px] text-muted-foreground">
				{label}
			</span>
			<Select
				key={options.length}
				label={label}
				placeholder={
					placeholder ?? options.find((option) => !option.value)?.label
				}
				value={value}
				onChange={onChange}
				options={options}
			/>
		</div>
	);
}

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
	/** Follows the instance to its new address. */
	onMoved?(target: InstanceId): void;
	onDeleted(): void;
}) {
	const t = useT();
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
	const [nextName, setNextName] = useState(name);
	const [targetProject, setTargetProject] = useState(project);
	const [targetPool, setTargetPool] = useState("");
	const [member, setMember] = useState("");
	const [snapshots, setSnapshots] = useState(true);
	const [fingerprint, setFingerprint] = useState<string>();

	const root = Object.entries(instance.expanded_devices ?? {}).find(
		([, device]) => device.type === "disk" && device.path === "/",
	);
	const projectOptions: SelectOption[] = (
		choices.data?.projects ?? [{ name: project }]
	).map(({ name: item }) => ({ value: item, label: item }));
	const poolOptions: SelectOption[] = [
		{ value: "", label: t("Same pool") },
		...(choices.data?.pools ?? []).map(({ name: item }) => ({
			value: item,
			label: item,
		})),
	];
	const imageOptions: SelectOption[] = [
		...(choices.data?.images ?? []).map((image) => ({
			value: image.fingerprint,
			label:
				image.aliases?.[0]?.name ||
				image.properties?.description ||
				image.fingerprint.slice(0, 12),
		})),
		{ value: emptyDisk, label: t("Empty disk") },
	];
	// Only the image the instance came from is a safe guess; any other is a choice.
	const ownImage =
		choices.data?.images.find(
			(image) => image.fingerprint === instance.config["volatile.base_image"],
		)?.fingerprint ?? "";
	const selectedImage = fingerprint ?? ownImage;
	const failure = choices.error && (
		<p role="alert" className="text-destructive">
			{choices.error}
		</p>
	);

	if (kind === "rename")
		return (
			<DrawerForm
				title={t("Rename {name}", { name: name })}
				submit={t("Rename")}
				dirty={nextName.trim() !== "" && nextName.trim() !== name}
				changed={nextName !== name}
				onClose={onClose}
				onSubmit={async () => {
					const next = nextName.trim();
					await run(instancePath(instance), json("POST", { name: next }));
					onMoved?.({ project, name: next });
				}}
			>
				<Field label={t("Name")}>
					<input
						className="input"
						value={nextName}
						onChange={(event) => setNextName(event.target.value)}
					/>
				</Field>
			</DrawerForm>
		);

	if (kind === "copy")
		return (
			<DrawerForm
				title={t("Copy {name}", { name: name })}
				submit={t("Copy")}
				dirty={nextName.trim() !== ""}
				changed={
					nextName !== name ||
					targetProject !== project ||
					targetPool !== "" ||
					!snapshots
				}
				onClose={onClose}
				onSubmit={async () => {
					const next = nextName.trim();
					const body = json("POST", {
						name: next,
						architecture: instance.architecture,
						config: Object.fromEntries(
							Object.entries(instance.config).filter(
								([key]) =>
									!key.startsWith("volatile.") || key === "volatile.base_image",
							),
						),
						devices:
							targetPool && root
								? {
										...instance.devices,
										[root[0]]: { ...root[1], pool: targetPool },
									}
								: instance.devices,
						profiles: instance.profiles,
						description: instance.description,
						ephemeral: instance.ephemeral,
						source: {
							type: "copy",
							source: name,
							project,
							instance_only: !snapshots,
						},
					});
					await handOver(
						{
							icon: CopyIcon,
							title: t("Copying {name}", { name }),
							done: t("{name} copied", { name }),
							failed: t("Could not copy {name}", { name }),
							open: () => ({
								label: t("Open"),
								to: pagePath({ project: targetProject, name: next }),
							}),
						},
						(report) =>
							run(
								`/1.0/instances?project=${encodeURIComponent(targetProject)}`,
								body,
								report,
							),
						onChanged,
					);
				}}
			>
				<Field label={t("Name")}>
					<input
						className="input"
						value={nextName}
						onChange={(event) => setNextName(event.target.value)}
					/>
				</Field>
				<SelectField
					label={t("Project")}
					options={projectOptions}
					value={targetProject}
					onChange={setTargetProject}
				/>
				<SelectField
					label={t("Storage pool")}
					options={poolOptions}
					value={targetPool}
					onChange={setTargetPool}
				/>
				<Checkbox
					label={t("Include snapshots")}
					checked={snapshots}
					onChange={setSnapshots}
				/>
				{failure}
			</DrawerForm>
		);

	if (kind === "move")
		return (
			<DrawerForm
				title={t("Move {name}", { name: name })}
				submit={t("Move")}
				dirty={targetProject !== project || !!targetPool || !!member}
				changed={targetProject !== project || !!targetPool || !!member}
				onClose={onClose}
				onSubmit={async () => {
					if (targetProject === project && !targetPool && !member)
						throw new Error(t("Choose another destination."));
					const target = { project: targetProject, name };
					const here = () => location.pathname.includes(pagePath(instance));
					await handOver(
						{
							icon: MoveIcon,
							title: t("Moving {name}", { name }),
							done: t("{name} moved", { name }),
							failed: t("Could not move {name}", { name }),
							open: () =>
								here() ? undefined : { label: t("Open"), to: pagePath(target) },
						},
						(report) =>
							run(
								instancePath(
									instance,
									member ? `?target=${encodeURIComponent(member)}` : "",
								),
								json("POST", {
									name,
									migration: true,
									...(member && { live: instance.status === "Running" }),
									...(targetProject !== project && { project: targetProject }),
									...(targetPool && { pool: targetPool }),
								}),
								report,
							),
						(worked) => {
							if (worked && here()) onMoved?.(target);
							onChanged();
						},
					);
				}}
			>
				<SelectField
					label={t("Project")}
					options={projectOptions}
					value={targetProject}
					onChange={setTargetProject}
				/>
				<SelectField
					label={t("Storage pool")}
					options={poolOptions}
					value={targetPool}
					onChange={setTargetPool}
				/>
				<TargetSelect value={member} onChange={setMember} />
				{failure}
			</DrawerForm>
		);

	if (kind === "rebuild")
		return (
			<DrawerForm
				title={t("Rebuild {name}", { name: name })}
				submit={t("Rebuild")}
				danger
				submitDisabled={!selectedImage}
				changed={selectedImage !== ownImage}
				onClose={onClose}
				onSubmit={async () => {
					await handOver(
						{
							icon: RebuildIcon,
							title: t("Rebuilding {name}", { name }),
							done: t("{name} rebuilt", { name }),
							failed: t("Could not rebuild {name}", { name }),
						},
						(report) =>
							run(
								instancePath(instance, "/rebuild"),
								json("POST", {
									source:
										selectedImage === emptyDisk
											? { type: "none" }
											: { type: "image", fingerprint: selectedImage },
								}),
								report,
							),
						onChanged,
					);
				}}
			>
				<SelectField
					label={t("Image")}
					options={imageOptions}
					placeholder={t("Choose an image")}
					value={selectedImage}
					onChange={setFingerprint}
				/>
				<p className="text-muted-foreground">
					{t("The root disk is erased. This cannot be undone.")}
				</p>
				{failure}
			</DrawerForm>
		);

	if (kind === "delete")
		return (
			<ConfirmDialog
				title={t("Delete {name}?", { name: name })}
				submit={t("Delete")}
				onClose={onClose}
				onConfirm={async () => {
					await run(instancePath(instance), { method: "DELETE" });
					onDeleted();
				}}
			>
				<p className="text-muted-foreground">
					{t("Its disk and snapshots go with it. This cannot be undone.")}
				</p>
			</ConfirmDialog>
		);
	return null;
}
