// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path } from "@/create/api";
import { useT } from "@/i18n";
import { useLoad } from "@/instance/use-load";
import { Checkbox, ConfirmDialog } from "@/layout/controls";
import {
	CopyIcon,
	DeleteIcon,
	DownloadIcon,
	RefreshIcon,
	RenameIcon,
	UploadIcon,
} from "@/layout/icons";
import { request } from "@/monitoring/api";
import { Empty } from "@/monitoring/panels";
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
	Failure,
	Field,
	IconAction,
	InlineForm,
	Lines,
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
	const [open, setOpen] = useState<{ alias?: Alias }>();
	const [removing, setRemoving] = useState<Alias>();
	const changed = () => {
		refresh();
		onChange();
	};
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	// Opened in the place of what was pressed: a line, the button or the empty list.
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
	const adding = !!open && !open.alias;
	return (
		<div className="space-y-3">
			{!data.length && !adding && (
				<Empty
					action={
						<AddButton onClick={() => setOpen({})}>{t("Alias")}</AddButton>
					}
				>
					{t("No aliases yet")}
				</Empty>
			)}
			<ul className="striped">
				{data.map((alias) =>
					open?.alias?.name === alias.name ? (
						<li key={alias.name}>{form}</li>
					) : (
						<li
							key={alias.name}
							className="flex items-center gap-2 rounded-lg px-3 py-1.5"
						>
							<span className="min-w-0 flex-1 break-all">
								{alias.name}
								{alias.description && (
									<span className="ml-3 text-muted-foreground">
										{alias.description}
									</span>
								)}
							</span>
							<IconAction
								label={t("Edit {name}", { name: alias.name })}
								icon={RenameIcon}
								onClick={() => setOpen({ alias })}
							/>
							<IconAction
								label={t("Delete {name}", { name: alias.name })}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(alias)}
							/>
						</li>
					),
				)}
			</ul>
			{adding
				? form
				: !!data.length && (
						<AddButton onClick={() => setOpen({})}>{t("Alias")}</AddButton>
					)}
			{removing && (
				<ConfirmDialog
					title={t("Delete {name}?", { name: removing.name })}
					submit={t("Delete")}
					onClose={() => setRemoving(undefined)}
					onConfirm={async () => {
						await destroy(one(removing.name));
						changed();
					}}
				>
					<p className="text-muted-foreground">{t("This cannot be undone.")}</p>
				</ConfirmDialog>
			)}
		</div>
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
				<ActionButton
					icon={RefreshIcon}
					run={async () => {
						await post(
							path(["images", image.fingerprint, "refresh"], {
								project: image.project,
							}),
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
					run={async () => {
						await patch(url, { public: !image.public });
						setTurn(turn + 1);
						refresh();
					}}
				>
					{image.public ? t("Make private") : t("Make public")}
				</ActionButton>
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
