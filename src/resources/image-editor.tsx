// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path } from "@/create/api";
import { useLoad } from "@/instance/use-load";
import { Checkbox } from "@/layout/controls";
import {
	DeleteIcon,
	DownloadIcon,
	RefreshIcon,
	RenameIcon,
} from "@/layout/icons";
import { request } from "@/monitoring/api";
import { Empty } from "@/monitoring/panels";
import type { Image } from "./api.ts";
import { destroy, post, put, readTagged } from "./editing/api.ts";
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
	const url = path(["images", image.fingerprint], { project: image.project });
	const one = (name: string) =>
		path(["images", "aliases", name], { project: image.project });
	const { data, error, refresh } = useLoad(url, async (signal) => {
		const { metadata } = await request<{ aliases: Alias[] | null }>(url, {
			signal,
		});
		return metadata.aliases ?? [];
	});
	const [open, setOpen] = useState<{ alias?: Alias; remove?: boolean }>();
	const changed = () => {
		refresh();
		onChange();
	};
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	return (
		<div className="space-y-3">
			{!data.length && (
				<Empty
					action={<AddButton onClick={() => setOpen({})}>Alias</AddButton>}
				>
					No aliases yet
				</Empty>
			)}
			<ul className="striped">
				{data.map((alias) => (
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
							label={`Edit ${alias.name}`}
							icon={RenameIcon}
							onClick={() => setOpen({ alias })}
						/>
						<IconAction
							label={`Delete ${alias.name}`}
							icon={DeleteIcon}
							danger
							onClick={() => setOpen({ alias, remove: true })}
						/>
					</li>
				))}
			</ul>
			{!!data.length && (
				<AddButton onClick={() => setOpen({})}>Alias</AddButton>
			)}
			{open?.remove && open.alias && (
				<InlineForm
					title={`Delete ${open.alias.name}?`}
					submit="Delete"
					danger
					onClose={() => setOpen(undefined)}
					onSubmit={async () => {
						await destroy(one(open.alias?.name ?? ""));
						changed();
					}}
				/>
			)}
			{open && !open.remove && (
				<InlineForm
					title={open.alias ? `Edit ${open.alias.name}` : "New alias"}
					submit={open.alias ? "Save" : "Create"}
					onClose={() => setOpen(undefined)}
					onSubmit={async (form) => {
						const name = String(form.get("name")).trim();
						const description = String(form.get("description"));
						const target = image.fingerprint;
						if (!open.alias)
							await post(
								path(["images", "aliases"], { project: image.project }),
								{
									name,
									description,
									target,
								},
							);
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
					<Field label="Name">
						<input
							name="name"
							required
							defaultValue={open.alias?.name}
							className="input"
						/>
					</Field>
					<Field label="Description">
						<input
							name="description"
							defaultValue={open.alias?.description}
							className="input"
						/>
					</Field>
				</InlineForm>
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
	const [turn, setTurn] = useState(0);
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
					<DownloadIcon className="size-4 text-primary" />
					Export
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
					Refresh from source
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
													label={label}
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
											label="Properties"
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
		</div>
	);
}
