// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useRef, useState } from "react";
import { path } from "@/create/api";
import { translate, useT } from "@/i18n";
import { message } from "@/instance/api";
import { Copy, useDrawerGuard } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { useReadOnly } from "@/layout/read-only";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { request } from "@/monitoring/api";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import { ALIAS_LENGTH, finishAlias, typeAlias } from "./alias-name.ts";
import { projectColumn } from "./columns.tsx";
import { destroy, patch, post } from "./editing/api.ts";
import { Field } from "./editing/ui.tsx";
import { ResourcePage } from "./resource-page.tsx";

interface ImageAlias {
	name: string;
	description: string;
	target: string;
	type?: string;
	project: string;
}

async function listAliases(
	project: string,
	signal: AbortSignal,
): Promise<ImageAlias[]> {
	const { metadata } = await request<Omit<ImageAlias, "project">[] | null>(
		path(["images", "aliases"], {
			recursion: "1",
			project: project === "default" ? undefined : project,
		}),
		{ signal },
	);
	return (metadata ?? []).map((alias) => ({ ...alias, project }));
}

async function readAliases(
	scope: ResourceScope,
	signal: AbortSignal,
): Promise<ImageAlias[]> {
	if (!scope.allProjects)
		return listAliases(scope.project ?? "default", signal);
	const { metadata } = await request<
		{ name: string; config?: Record<string, string> | null }[] | null
	>("/1.0/projects?recursion=1", { signal });
	const names = (metadata ?? [])
		.filter(({ config }) => config?.["features.images"] !== "false")
		.map(({ name }) => name);
	const lists = await Promise.all(
		names.map((name) => listAliases(name, signal).catch(() => [])),
	);
	return lists.flat();
}

const short = (target: string) => target.slice(0, 12);

const columns: Column<ImageAlias>[] = [
	{ key: "name", label: "Name", value: (alias) => alias.name },
	{
		key: "description",
		label: "Description",
		priority: 2,
		clip: true,
		value: (alias) => alias.description || undefined,
	},
	{
		key: "target",
		label: "Target",
		card: "line",
		value: (alias) => alias.target,
		cell: (alias) => (
			<Copy mono value={alias.target}>
				{short(alias.target)}
			</Copy>
		),
	},
	{
		key: "type",
		label: "Type",
		card: "side",
		value: (alias) =>
			alias.type === "container"
				? translate("Container")
				: alias.type === "virtual-machine"
					? translate("Virtual machine")
					: undefined,
	},
	projectColumn(),
];

function AliasEditor({
	alias,
	refresh,
	open,
}: {
	alias: ImageAlias;
	refresh(): void;
	open(id?: string): void;
}) {
	const t = useT();
	const [name, setName] = useState(alias.name);
	const [description, setDescription] = useState(alias.description ?? "");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const trimmed = finishAlias(name);
	const renamed = trimmed !== alias.name;
	const changedDescription = description !== (alias.description ?? "");
	const dirty = renamed || changedDescription;
	const url = path(["images", "aliases", alias.name], {
		project: alias.project === "default" ? undefined : alias.project,
	});
	const attempt = async () => {
		if (!trimmed) {
			const reason = t("Name is required.");
			setError(reason);
			throw new Error(reason);
		}
		if (!dirty) return;
		setBusy(true);
		setError(undefined);
		try {
			if (changedDescription) await patch(url, { description });
			if (renamed) await post(url, { name: trimmed });
			refresh();
			if (renamed) open(`${alias.project}/${trimmed}`);
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
	};
	const save = async (): Promise<boolean> => {
		try {
			await attempt();
			return true;
		} catch {
			return false;
		}
	};
	useDrawerGuard(dirty, attempt);
	const form = useRef<HTMLFormElement>(null);
	useSaveShortcut(form, dirty && !busy);
	// The details above already say everything.
	if (useReadOnly()) return null;
	return (
		<form
			ref={form}
			className="space-y-4 text-sm"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<Field label={t("Name")}>
				<input
					name="name"
					required
					value={name}
					maxLength={ALIAS_LENGTH}
					onChange={(event) => setName(typeAlias(event.target))}
					className="input"
				/>
			</Field>
			<Field label={t("Description")}>
				<input
					name="description"
					value={description}
					onChange={(event) => setDescription(event.target.value)}
					className="input"
				/>
			</Field>
			{error && (
				<p role="alert" className="break-words text-destructive">
					{error}
				</p>
			)}
			{dirty && (
				<div className="flex justify-end gap-2">
					<button
						type="button"
						className="control"
						onClick={() => {
							setName(alias.name);
							setDescription(alias.description ?? "");
							setError(undefined);
						}}
					>
						{t("Discard")}
					</button>
					<button
						type="submit"
						disabled={busy}
						aria-busy={busy}
						className="primary disabled:opacity-50"
					>
						<BusyLabel busy={busy}>{t("Save")}</BusyLabel>
						<SaveKey />
					</button>
				</div>
			)}
			<UnsavedGuard dirty={dirty} onSave={attempt} />
		</form>
	);
}

export function ImageAliasesPage({ tabs }: { tabs: ReactNode }) {
	const t = useT();
	return (
		<ResourcePage
			title={t("Images")}
			kind="alias"
			noun="aliases"
			empty={{
				title: t("No alias yet"),
				help: t("An alias is a name that points to an image."),
			}}
			tabs={tabs}
			read={readAliases}
			columns={columns}
			rowKey={(alias) => `${alias.project}/${alias.name}`}
			rowLabel={(alias) => alias.name}
			itemId={(alias) => `${alias.project}/${alias.name}`}
			param="alias"
			missing="This alias is no longer on the server"
			details={(alias) => [
				["Name", alias.name],
				["Description", alias.description || ""],
				["Target", <Copy mono key="target" value={alias.target} />],
				[
					"Type",
					alias.type === "virtual-machine"
						? t("Virtual machine")
						: alias.type === "container"
							? t("Container")
							: "",
				],
				["Project", alias.project],
			]}
			remove={(alias) =>
				destroy(
					path(["images", "aliases", alias.name], {
						project: alias.project === "default" ? undefined : alias.project,
					}),
				)
			}
			editor={(alias, { refresh, open }) => (
				<AliasEditor
					key={`${alias.project}/${alias.name}`}
					alias={alias}
					refresh={refresh}
					open={open}
				/>
			)}
		/>
	);
}
