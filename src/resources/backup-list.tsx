// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { archiveName } from "@/create/random-name";
import { useT } from "@/i18n";
import { formatDate, lastSegment } from "@/instance/api";
import { BackupList, rowPathFor } from "@/instance/entries";
import { useLoad } from "@/instance/use-load";
import { request } from "@/monitoring/api";
import { destroy, post } from "./editing/api.ts";
import { Failure, Lines } from "./editing/ui.tsx";

interface Backup {
	name: string;
	created_at: string;
	expires_at: string;
	volume_only?: boolean;
	optimized_storage?: boolean;
}

function BackupFacts({ url, volume }: { url: string; volume: boolean }) {
	const t = useT();
	const { data, error } = useLoad(url, async (signal) => {
		const { metadata } = await request<Backup>(url, { signal });
		return metadata;
	});
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	return (
		<dl className="space-y-3">
			<div>
				<dt className="text-[13px] text-muted-foreground">{t("Created")}</dt>
				<dd className="mt-0.5 tabular-nums">{formatDate(data.created_at)}</dd>
			</div>
			<div>
				<dt className="text-[13px] text-muted-foreground">{t("Expires")}</dt>
				<dd className="mt-0.5 tabular-nums">{formatDate(data.expires_at)}</dd>
			</div>
			{volume && (
				<>
					<div>
						<dt className="text-[13px] text-muted-foreground">
							{t("Volume only")}
						</dt>
						<dd className="mt-0.5">{data.volume_only ? t("Yes") : t("No")}</dd>
					</div>
					<div>
						<dt className="text-[13px] text-muted-foreground">
							{t("Optimized storage")}
						</dt>
						<dd className="mt-0.5">
							{data.optimized_storage ? t("Yes") : t("No")}
						</dd>
					</div>
				</>
			)}
		</dl>
	);
}

/** Incus may answer with "object/backup" for the name. */
const short = (backup: Backup) => lastSegment(backup.name);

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
	const rowPath = (backup: Backup) => rowPathFor(url, short(backup));
	return (
		<BackupList<Backup>
			url={url}
			owner={owner}
			rowName={short}
			exportUrl={(backup) => rowPathFor(url, short(backup), "/export")}
			downloadName={(backup) => `${archiveName(owner, short(backup))}.tar.gz`}
			contentField={volume ? "volume_only" : undefined}
			facts={(backup) => <BackupFacts url={rowPath(backup)} volume={volume} />}
			save={async (backup, next) => {
				await post(rowPath(backup), { name: next.name });
			}}
			remove={(backup) => destroy(rowPath(backup))}
		/>
	);
}
