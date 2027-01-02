// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path } from "@/create/api";
import { useT } from "@/i18n";
import { useLoad } from "@/instance/use-load";
import { Checkbox } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import {
	CopyIcon,
	DownloadIcon,
	RefreshIcon,
	RenameIcon,
	UploadIcon,
} from "@/layout/icons";
import { useReadOnly } from "@/layout/read-only";
import { useRemoval } from "@/layout/removal";
import { request } from "@/monitoring/api";
import { ALIAS_LENGTH, finishAlias, typeAlias } from "./alias-name.ts";
import type { Image } from "./api.ts";
import { destroy, patch, post, put, readTagged } from "./editing/api.ts";
import { Definition } from "./editing/definition.tsx";
import {
	ActionButton,
	AddButton,
	ConfigEditor,
	Tabs,
} from "./editing/parts.tsx";
import {
	Expiry,
	Field,
	IconAction,
	InlineForm,
	ListTab,
} from "./editing/ui.tsx";
import { ImageSecretDrawer, PushImageDrawer } from "./image-transfer.tsx";

interface Definable {
	auto_update: boolean;
	public: boolean;
	expires_at: string;
	profiles: string[] | null;
	properties: Record<string, string> | null;
}

interface Alias {
	name: string;
	description: string;
}

const aliasColumns: Column<Alias>[] = [
	{ key: "name", label: "Name", value: (alias) => alias.name },
	{
		key: "description",
		label: "Description",
		clip: true,
		card: "line",
		value: (alias) => alias.description || undefined,
	},
];

function Aliases({ image, onChange }: { image: Image; onChange(): void }) {
	const t = useT();
	const url = path(["images", image.fingerprint], { project: image.project });
	const one = (name: string) =>
		path(["images", "aliases", name], { project: image.project });
	const { data, error, refresh } = useLoad(url, async (signal) => {
		const { metadata } = await request<{ aliases: Alias[] | null }>(url, {
			signal,
		});
		return metadata.aliases ?? [];
	});
	const readOnly = useReadOnly();
	const [open, setOpen] = useState<{ alias?: Alias }>();
	const changed = () => {
		refresh();
		onChange();
	};
	const removal = useRemoval<Alias>({
		rows: data,
		rowKey: (alias) => alias.name,
		remove: (alias) => destroy(one(alias.name)),
		onDone: changed,
	});
	const form = open && (
		<InlineForm
			title={
				open.alias ? t("Edit {name}", { name: open.alias.name }) : "New alias"
			}
			submit={open.alias ? "Save" : "Create"}
			onClose={() => setOpen(undefined)}
			onSubmit={async (form) => {
				const name = finishAlias(String(form.get("name")));
				const description = String(form.get("description"));
				const target = image.fingerprint;
				if (!open.alias)
					await post(path(["images", "aliases"], { project: image.project }), {
						name,
						description,
						target,
					});
				else {
					if (description !== open.alias.description) {
						const { etag } = await readTagged<Alias>(one(open.alias.name));
						await put(one(open.alias.name), { description, target }, etag);
					}
					if (name !== open.alias.name)
						await post(one(open.alias.name), { name });
				}
				changed();
			}}
		>
			<Field label={t("Name")}>
				<input
					name="name"
					required
					maxLength={ALIAS_LENGTH}
					defaultValue={open.alias?.name}
					onInput={(event) => typeAlias(event.currentTarget)}
					className="input"
				/>
			</Field>
			<Field label={t("Description")}>
				<input
					name="description"
					defaultValue={open.alias?.description}
					className="input"
				/>
			</Field>
		</InlineForm>
	);
	return (
		<ListTab
			label={t("Aliases")}
			rows={data}
			error={error}
			columns={aliasColumns}
			rowKey={(alias) => alias.name}
			form={form}
			removal={readOnly ? undefined : removal}
			empty={{ title: t("No aliases yet") }}
			create={
				readOnly ? undefined : (
					<AddButton onClick={() => setOpen({})}>{t("Alias")}</AddButton>
				)
			}
			actions={
				readOnly
					? undefined
					: (alias) => (
							<IconAction
								label={t("Edit {name}", { name: alias.name })}
								icon={RenameIcon}
								onClick={() => setOpen({ alias })}
							/>
						)
			}
		/>
	);
}

export function ImageEditor({
	image,
	refresh,
}: {
	image: Image;
	refresh(): void;
}) {
	const t = useT();
	const readOnly = useReadOnly();
	const [turn, setTurn] = useState(0);
	const [drawer, setDrawer] = useState<"push" | "secret">();
	const url = path(["images", image.fingerprint], { project: image.project });
	return (
		<div className="space-y-5">
			<div className="flex flex-wrap gap-2">
				<a
					className="control"
					href={path(["images", image.fingerprint, "export"], {
						project: image.project,
					})}
					download
				>
					<DownloadIcon className="size-4 text-muted-foreground" />
					{t("Export")}
				</a>
				{!readOnly && (
					<>
						<ActionButton
							icon={RefreshIcon}
							title={t("Refreshing this image")}
							done={t("Image refreshed")}
							failed={t("Could not refresh this image")}
							confirm
							run={async (report) => {
								await post(
									path(["images", image.fingerprint, "refresh"], {
										project: image.project,
									}),
									{},
									report,
								);
								setTurn(turn + 1);
								refresh();
							}}
						>
							{t("Refresh from source")}
						</ActionButton>
						<button
							type="button"
							className="control"
							onClick={() => setDrawer("push")}
						>
							<UploadIcon className="size-4 text-muted-foreground" />
							{t("Push to server")}
						</button>
						<button
							type="button"
							className="control"
							onClick={() => setDrawer("secret")}
						>
							<CopyIcon className="size-4 text-muted-foreground" />
							{t("Share secret")}
						</button>
						<ActionButton
							title={t("Changing this image")}
							done={t("Image changed")}
							failed={t("Could not change this image")}
							run={async () => {
								await patch(url, { public: !image.public });
								setTurn(turn + 1);
								refresh();
							}}
						>
							{image.public ? t("Make private") : t("Make public")}
						</ActionButton>
					</>
				)}
			</div>
			<Tabs
				tabs={[
					{
						label: "Properties",
						content: (
							<Definition<Definable>
								key={turn}
								url={url}
								writable={[
									"auto_update",
									"public",
									"expires_at",
									"profiles",
									"properties",
								]}
								description={false}
								config={false}
								onSaved={refresh}
							>
								{(draft, change) => (
									<>
										{(
											[
												["public", "Public"],
												["auto_update", "Auto update"],
											] as const
										).map(([key, label]) => (
											<div key={key}>
												<Checkbox
													label={t(label)}
													checked={draft[key]}
													onChange={(next) => change({ [key]: next })}
												/>
											</div>
										))}
										<Expiry
											value={draft.expires_at}
											onChange={(expires_at) => change({ expires_at })}
										/>
										<ConfigEditor
											label={t("Properties")}
											value={draft.properties}
											hidden={() => false}
											onChange={(properties) => change({ properties })}
										/>
									</>
								)}
							</Definition>
						),
					},
					{
						label: "Aliases",
						content: <Aliases image={image} onChange={refresh} />,
					},
				]}
			/>
			{drawer === "push" && (
				<PushImageDrawer image={image} onClose={() => setDrawer(undefined)} />
			)}
			{drawer === "secret" && (
				<ImageSecretDrawer image={image} onClose={() => setDrawer(undefined)} />
			)}
		</div>
	);
}
