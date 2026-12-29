// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { formatDate, lastSegment } from "@/instance/api";
import { Checkbox } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { DownloadIcon, RenameIcon } from "@/layout/icons";
import { post } from "./editing/api.ts";
import { Collection } from "./editing/collection.tsx";
import {
	Download,
	Expiry,
	expiresAt,
	Field,
	IconAction,
	InlineForm,
} from "./editing/ui.tsx";

interface Backup {
	name: string;
	created_at: string;
	expires_at: string;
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
	const [base, query] = url.split("?");
	const one = (backup: Backup, sub = "") =>
		`${base}/${encodeURIComponent(short(backup))}${sub}?${query}`;
	const [renaming, setRenaming] = useState<{
		backup: Backup;
		refresh(): void;
	}>();
	return (
		<>
			<Collection<Backup>
				label="Backups"
				noun="Backup"
				url={url}
				columns={columns}
				id={short}
				create={{
					fields: (
						<>
							<Field label="Name">
								<input name="name" placeholder="Automatic" className="input" />
							</Field>
							<Expiry />
							{volume && (
								<Checkbox
									name="snapshots"
									label="Include snapshots"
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
						<Download
							label={`Download ${short(backup)}`}
							icon={DownloadIcon}
							href={one(backup, "/export")}
							name={`${owner}-${short(backup)}.tar.gz`}
						/>
						<IconAction
							label={`Rename ${short(backup)}`}
							icon={RenameIcon}
							onClick={() => setRenaming({ backup, refresh })}
						/>
					</>
				)}
			/>
			{renaming && (
				<InlineForm
					title={`Rename ${short(renaming.backup)}`}
					submit="Rename"
					onClose={() => setRenaming(undefined)}
					onSubmit={async (form) => {
						await post(one(renaming.backup), {
							name: String(form.get("name")),
						});
						renaming.refresh();
					}}
				>
					<Field label="Name">
						<input
							name="name"
							required
							defaultValue={short(renaming.backup)}
							className="input"
						/>
					</Field>
				</InlineForm>
			)}
		</>
	);
}
