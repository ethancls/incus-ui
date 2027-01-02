// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useCan } from "@/auth/rights";
import { archiveName } from "@/create/random-name";
import { useT } from "@/i18n";
import { UploadIcon } from "@/layout/icons";
import { ReadOnly } from "@/layout/read-only";
import { request } from "@/monitoring/api";
import { formatDate, instancePath, json, run } from "./api.ts";
import { useInstance } from "./context.ts";
import { BackupList, type BackupRow, SectionHeading } from "./entries.tsx";
import { InstanceSnapshots } from "./snapshots.tsx";
import { Failure, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Backup extends BackupRow {
	instance_only: boolean;
	optimized_storage?: boolean;
}

function BackupFacts({ url }: { url: string }) {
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
			<div>
				<dt className="text-[13px] text-muted-foreground">{t("Content")}</dt>
				<dd className="mt-0.5">
					{data.instance_only ? t("Instance only") : t("With snapshots")}
				</dd>
			</div>
			<div>
				<dt className="text-[13px] text-muted-foreground">{t("Format")}</dt>
				<dd className="mt-0.5">
					{data.optimized_storage ? t("Pool-optimized") : t("Plain tarball")}
				</dd>
			</div>
		</dl>
	);
}

function InstanceBackups() {
	const t = useT();
	const { instance, refresh: refreshInstance } = useInstance();
	const can = useCan();
	const keeps = can("instance.backup", instance.project, instance.name);
	const base = instancePath(instance, "/backups");
	const rowPath = (row: Backup) =>
		instancePath(instance, `/backups/${encodeURIComponent(row.name)}`);
	return (
		<section aria-label={t("Backups")}>
			<ReadOnly when={!keeps}>
				<BackupList<Backup>
					heading={
						<SectionHeading
							title={t("Backups")}
							help={t("Archives to download, or to restore elsewhere.")}
						>
							{can("instance.create", instance.project) && (
								<Link
									to="/new/$kind"
									params={{ kind: "instance" }}
									search={{ project: instance.project, source: "backup" }}
									className="control tinted gap-1.5"
								>
									<UploadIcon className="size-4" />
									{t("Restore a backup")}
								</Link>
							)}
						</SectionHeading>
					}
					url={base}
					interval={10_000}
					owner={instance.name}
					rowName={(row) => row.name}
					exportUrl={(row) => `${rowPath(row)}/export`}
					downloadName={(row) =>
						`${archiveName(instance.name, row.name)}.tar.gz`
					}
					contentField="instance_only"
					facts={(row) => <BackupFacts url={rowPath(row)} />}
					save={async (row, next) => {
						await run(rowPath(row), json("POST", { name: next.name }));
					}}
					remove={(row) => run(rowPath(row), { method: "DELETE" })}
					onChanged={refreshInstance}
				/>
			</ReadOnly>
		</section>
	);
}

/** Both ways back to an earlier state, on one tab. */
export function InstanceRecovery() {
	return (
		<div className="space-y-10">
			<InstanceSnapshots />
			<InstanceBackups />
		</div>
	);
}
