// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { NameInput } from "@/create/form";
import { archiveName, nameAfter } from "@/create/random-name";
import { useT } from "@/i18n";
import { formatDate, lastSegment } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { Checkbox, Drawer } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { DownloadIcon, InfoIcon, RenameIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import { post } from "./editing/api.ts";
import { Collection } from "./editing/collection.tsx";
import {
	Download,
	Expiry,
	expiresAt,
	Facts,
	Failure,
	Field,
	IconAction,
	InlineForm,
	Lines,
} from "./editing/ui.tsx";

interface Backup {
	name: string;
	created_at: string;
	expires_at: string;
}

interface BackupDetail extends Backup {
	volume_only?: boolean;
	optimized_storage?: boolean;
}

function BackupFacts({ url, volume }: { url: string; volume: boolean }) {
	const t = useT();
	const { data, error } = useLoad(url, async (signal) => {
		const { metadata } = await request<BackupDetail>(url, { signal });
		return metadata;
	});
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	const fields: [string, string][] = [
		["Name", data.name],
		["Created", formatDate(data.created_at)],
		["Expires", formatDate(data.expires_at)],
		...(volume
			? ([
					["Volume only", data.volume_only ? t("Yes") : t("No")],
					["Optimized storage", data.optimized_storage ? t("Yes") : t("No")],
				] as [string, string][])
			: []),
	];
	return <Facts fields={fields} />;
}

/** Incus may answer with "object/backup" for the name. */
const short = (backup: Backup) => lastSegment(backup.name);

const columns: Column<Backup>[] = [
	{ key: "name", label: "Name", value: short },
	{
		key: "created",
		label: "Created",
		value: (b) => b.created_at,
		cell: (b) => formatDate(b.created_at),
	},
	{
		key: "expires",
		label: "Expires",
		value: (b) => b.expires_at,
		cell: (b) => formatDate(b.expires_at),
	},
];

/** Backups of a volume or a bucket; `url` carries the query. */
export function Backups({
	url,
	owner,
	volume = false,
}: {
	url: string;
	owner: string;
	volume?: boolean;
}) {
	const t = useT();
	const [base, query] = url.split("?");
	const one = (backup: Backup, sub = "") =>
		`${base}/${encodeURIComponent(short(backup))}${sub}?${query}`;
	const [renaming, setRenaming] = useState<{
		backup: Backup;
		refresh(): void;
	}>();
	const [opened, setOpened] = useState<Backup>();
	return (
		<>
			<Collection<Backup>
				form={
					renaming && (
						<InlineForm
							key={short(renaming.backup)}
							title={t("Rename {backup}", { backup: short(renaming.backup) })}
							submit={t("Rename")}
							onClose={() => setRenaming(undefined)}
							onSubmit={async (form) => {
								await post(one(renaming.backup), {
									name: String(form.get("name")),
								});
								renaming.refresh();
							}}
						>
							<Field label={t("Name")}>
								<input
									name="name"
									required
									defaultValue={short(renaming.backup)}
									className="input"
								/>
							</Field>
						</InlineForm>
					)
				}
				label={t("Backups")}
				noun="Backup"
				url={url}
				columns={columns}
				id={short}
				create={{
					fields: (
						<>
							<Field label={t("Name")}>
								<NameInput
									name="name"
									required={false}
									placeholder={t("Automatic")}
									make={nameAfter(owner)}
								/>
							</Field>
							<Expiry />
							{volume && (
								<Checkbox
									name="snapshots"
									label={t("Include snapshots")}
									defaultChecked
								/>
							)}
						</>
					),
					body: (form) => ({
						name: String(form.get("name")),
						...(volume && { volume_only: !form.get("snapshots") }),
						expires_at: expiresAt(form),
					}),
				}}
				actions={(backup, refresh) => (
					<>
						<IconAction
							label={t("Details of {backup}", { backup: short(backup) })}
							icon={InfoIcon}
							onClick={() => setOpened(backup)}
						/>
						<Download
							label={t("Download {backup}", { backup: short(backup) })}
							icon={DownloadIcon}
							href={one(backup, "/export")}
							name={`${archiveName(owner, short(backup))}.tar.gz`}
						/>
						<IconAction
							label={t("Rename {backup}", { backup: short(backup) })}
							icon={RenameIcon}
							onClick={() => setRenaming({ backup, refresh })}
						/>
					</>
				)}
			/>
			{opened && (
				<Drawer
					title={t("Backup {opened}", { opened: short(opened) })}
					open
					onClose={() => setOpened(undefined)}
				>
					<BackupFacts url={one(opened)} volume={volume} />
				</Drawer>
			)}
		</>
	);
}
