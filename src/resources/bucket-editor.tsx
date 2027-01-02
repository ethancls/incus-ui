// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { path } from "@/create/api";
import { useT } from "@/i18n";
import { Copy, Glyph } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { CopyIcon } from "@/layout/icons";
import { Group, Groups, Row } from "@/layout/pairs";
import { useReadOnly } from "@/layout/read-only";
import { notifyFailure } from "@/layout/toast";
import { request } from "@/monitoring/api";
import { formatSize } from "@/monitoring/format";
import type { Bucket } from "./api.ts";
import { Backups } from "./backup-list.tsx";
import { BucketAddress } from "./bucket-address.tsx";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import { Choice, Field, IconAction } from "./editing/ui.tsx";
import { SecretValue } from "./secret-value.tsx";
import { wordFor } from "./words.ts";

interface Key {
	name: string;
	description: string;
	role: string;
	"access-key": string;
	"secret-key": string;
}

const roles = ["admin", "read-only"];
const roleOptions = () =>
	roles.map((role) => ({ value: role, label: wordFor(role) }));

const keyColumns: Column<Key>[] = [
	{ key: "name", label: "Name", value: (k) => k.name },
	{ key: "role", label: "Role", value: (k) => wordFor(k.role), card: "side" },
	{
		key: "access-key",
		label: "Access key",
		card: "line",
		value: (k) => k["access-key"],
		cell: (k) => <Copy mono value={k["access-key"]} />,
	},
	{
		key: "description",
		label: "Description",
		priority: 2,
		clip: true,
		card: "line",
		value: (k) => k.description || undefined,
	},
];

export function BucketEditor({
	bucket,
	refresh,
}: {
	bucket: Bucket;
	refresh(): void;
}) {
	const t = useT();
	const { name, pool, project } = bucket;
	const sub = (...parts: string[]) =>
		path(["storage-pools", pool, "buckets", name, ...parts], { project });
	// What a client asks for apart from the bucket name.
	const endpoint = URL.canParse(bucket.s3_url)
		? new URL(bucket.s3_url).origin
		: undefined;
	const keys = useKeys("storage_bucket_*");
	// Incus gives the keys of a bucket only to those who can change it.
	const readOnly = useReadOnly();
	return (
		<Tabs
			tabs={[
				{
					label: "Overview",
					content: (
						<div className="space-y-8">
							<BucketAddress bucket={bucket} onApplied={refresh} />
							<Groups>
								<Group title={t("Details")}>
									<Row label={t("Description")}>
										{bucket.description || t("None")}
									</Row>
									<Row label={t("Pool")}>
										<Link
											to="/storage-pools"
											search={{ pool } as never}
											className="item-link"
										>
											{pool}
											<Glyph name="open" />
										</Link>
									</Row>
									<Row label={t("Project")}>{project}</Row>
									{bucket.location && bucket.location !== "none" && (
										<Row label={t("Location")}>{bucket.location}</Row>
									)}
									<Row label={t("Size limit")}>
										{formatSize(bucket.config?.size)}
									</Row>
								</Group>
								<Group title={t("S3 connection")}>
									<Row label={t("S3 URL")}>
										{bucket.s3_url ? (
											<Copy mono value={bucket.s3_url} />
										) : (
											t("None")
										)}
									</Row>
									{endpoint && (
										<Row label={t("Endpoint")}>
											<Copy mono value={endpoint} />
										</Row>
									)}
									<Row label={t("Bucket")}>
										<Copy mono value={name} />
									</Row>
								</Group>
							</Groups>
							{!readOnly && (
								<section aria-label={t("Access keys")} className="space-y-3">
									<h2 className="text-sm font-medium">{t("Access keys")}</h2>
									<Collection<Key>
										label={t("Access keys")}
										noun="Key"
										url={sub("keys")}
										columns={keyColumns}
										id={(key) => key.name}
										create={{
											fields: (
												<>
													<Field label={t("Name")}>
														<input name="name" required className="input" />
													</Field>
													<Choice
														label={t("Role")}
														name="role"
														defaultValue={roles[0]}
														values={roleOptions()}
													/>
													<Field label={t("Description")}>
														<input name="description" className="input" />
													</Field>
												</>
											),
											body: (form) => Object.fromEntries(form.entries()),
										}}
										actions={(key) => (
											<IconAction
												label={t("Copy secret key of {name}", {
													name: key.name,
												})}
												icon={CopyIcon}
												onClick={async () => {
													try {
														const { metadata } = await request<Key>(
															sub("keys", key.name),
														);
														await navigator.clipboard.writeText(
															metadata["secret-key"],
														);
													} catch (cause) {
														notifyFailure(
															t("Could not copy the secret key"),
															cause,
														);
													}
												}}
											/>
										)}
										editor={(key, changed) => (
											<div className="space-y-4">
												<div className="flex flex-wrap gap-x-8 gap-y-3">
													<div className="min-w-0">
														<p className="mb-1 text-[13px] text-muted-foreground">
															{t("Access key")}
														</p>
														<div className="flex min-h-9 items-center">
															<Copy mono value={key["access-key"]} />
														</div>
													</div>
													<SecretValue value={key["secret-key"]} />
												</div>
												<Definition<Key>
													url={sub("keys", key.name)}
													writable={[
														"description",
														"role",
														"access-key",
														"secret-key",
													]}
													config={false}
													onSaved={changed}
												>
													{(draft, change) => (
														<Choice
															label={t("Role")}
															value={draft.role}
															values={roleOptions()}
															onChange={(role) => change({ role })}
														/>
													)}
												</Definition>
											</div>
										)}
									/>
								</section>
							)}
						</div>
					),
				},
				{
					label: "Backups",
					content: <Backups url={sub("backups")} owner={name} />,
				},
				{
					label: "Configuration",
					content: (
						<Definition<Pick<Bucket, "description" | "config">>
							url={sub()}
							partial
							writable={["description", "config"]}
							keys={keys}
							onSaved={refresh}
						/>
					),
				},
			]}
		/>
	);
}
