// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path } from "@/create/api";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { CopyIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import type { Bucket } from "./api.ts";
import { Backups } from "./backup-list.tsx";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import { Choice, Failure, Field, IconAction } from "./editing/ui.tsx";
import { SecretValue } from "./secret-value.tsx";

interface Key {
	name: string;
	description: string;
	role: string;
	"access-key": string;
	"secret-key": string;
}

const roles = ["admin", "read-only"];

const keyColumns: Column<Key>[] = [
	{ key: "name", label: "Name", value: (k) => k.name },
	{ key: "role", label: "Role", value: (k) => k.role, card: "side" },
	{
		key: "description",
		label: "Description",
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
	const keys = useKeys("storage_bucket_*");
	const [copyError, setCopyError] = useState<string>();
	return (
		<Tabs
			tabs={[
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
				{
					label: "Keys",
					content: (
						<div className="space-y-3">
							{copyError && <Failure>{copyError}</Failure>}
							<Collection<Key>
								label={t("Keys")}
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
												values={roles}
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
										label={t("Copy secret key of {name}", { name: key.name })}
										icon={CopyIcon}
										onClick={async () => {
											setCopyError(undefined);
											try {
												const { metadata } = await request<Key>(
													sub("keys", key.name),
												);
												await navigator.clipboard.writeText(
													metadata["secret-key"],
												);
											} catch (cause) {
												setCopyError(message(cause));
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
													values={roles}
													onChange={(role) => change({ role })}
												/>
											)}
										</Definition>
									</div>
								)}
							/>
						</div>
					),
				},
				{
					label: "Backups",
					content: <Backups url={sub("backups")} owner={name} />,
				},
			]}
		/>
	);
}
