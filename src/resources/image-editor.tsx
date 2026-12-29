// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path } from "@/create/api";
import { fromInput, toLocalInput } from "@/instance/snapshots";
import { Failure, Field, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import {
	DeleteIcon,
	DownloadIcon,
	RefreshIcon,
	RenameIcon,
} from "@/layout/icons";
import { request } from "@/monitoring/api";
import type { Image } from "./api.ts";
import { destroy, post, put } from "./editing/api.ts";
import { Definition } from "./editing/definition.tsx";
import {
	ActionButton,
	AddButton,
	ConfigEditor,
	Modal,
	Tabs,
} from "./editing/parts.tsx";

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

/** Incus writes year 1 or 1970 for an image that never expires. */
const expiry = (value: string) => (value < "1971" ? "" : toLocalInput(value));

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
			<AddButton onClick={() => setOpen({})}>Alias</AddButton>
			{open?.remove && open.alias && (
				<Modal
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
				<Modal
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
							if (description !== open.alias.description)
								await put(one(open.alias.name), { description, target }, "");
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
				</Modal>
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
											<label
												key={key}
												className="flex cursor-pointer items-center gap-2"
											>
												<input
													type="checkbox"
													className="size-4 cursor-pointer accent-primary"
													checked={draft[key]}
													onChange={(e) => change({ [key]: e.target.checked })}
												/>
												{label}
											</label>
										))}
										<label className="block">
											<span className="mb-1 block text-[13px] text-muted-foreground">
												Expires
											</span>
											<input
												type="datetime-local"
												className="input"
												defaultValue={expiry(draft.expires_at)}
												onChange={(e) =>
													change({ expires_at: fromInput(e.target.value) })
												}
											/>
										</label>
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
