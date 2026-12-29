// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path } from "@/create/api";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import type { Column } from "@/layout/data-table";
import { CheckIcon, CopyIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import type { Bucket } from "./api.ts";
import { Backups } from "./backup-list.tsx";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import { Choice, Failure, Field, IconAction } from "./editing/ui.tsx";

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
	{ key: "role", label: "Role", value: (k) => k.role },
	{
		key: "description",
		label: "Description",
		value: (k) => k.description || undefined,
	},
];

/** Puts a credential on the clipboard without ever showing it. */
function SecretCopy({ label, value }: { label: string; value: string }) {
	const [done, setDone] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<>
			<button
				type="button"
				className="control"
				onClick={async () => {
					try {
						await navigator.clipboard.writeText(value);
						setDone(true);
						setTimeout(() => setDone(false), 1500);
					} catch (cause) {
						setError(message(cause));
					}
				}}
			>
				{done ? (
					<CheckIcon className="size-4 text-(--positive)" />
				) : (
					<CopyIcon className="size-4 text-muted-foreground" />
				)}
				{label}
			</button>
			{error && <Failure>{error}</Failure>}
		</>
	);
}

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
										<div className="flex flex-wrap gap-2">
											<SecretCopy
												label={t("Access key")}
												value={key["access-key"]}
											/>
											<SecretCopy
												label={t("Secret key")}
												value={key["secret-key"]}
											/>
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
