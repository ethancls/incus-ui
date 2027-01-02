// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import { scopedKey } from "../resources/columns.tsx";
import { SecretValue } from "../resources/secret-value.tsx";
import { create, list, path } from "./api.ts";
import { compact, gibibytes, useLead, usePools } from "./common.ts";
import {
	Choose,
	Field,
	Form,
	Identity,
	NameInput,
	NumberInput,
	Section,
	useProject,
} from "./form.tsx";
import { useCreatePresets } from "./store.ts";

interface Key {
	"access-key": string;
	"secret-key": string;
}

export function BucketForm() {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [size, setSize] = useState("");
	const [description, setDescription] = useState("");
	const presetPool = useCreatePresets()?.pool;
	const [chosen, setPool] = useState(presetPool ?? "");
	const [made, setMade] = useState<Key>();
	const pools = usePools().data;
	const pool = chosen || (pools?.[0]?.name ?? "");
	const show = () =>
		lead(project, "storage/buckets", {
			item: scopedKey({ project, pool, name }),
		});

	if (made)
		return (
			<div className="space-y-4">
				<p className="text-muted-foreground">{t("Shown only once")}</p>
				<div>
					<p className="text-[13px] text-muted-foreground">{t("Access key")}</p>
					<div className="mt-1">
						<Copy value={made["access-key"]} />
					</div>
				</div>
				<SecretValue value={made["secret-key"]} />
				<div className="flex justify-end pt-2">
					<button type="button" onClick={show} className="primary">
						{t("Done")}
					</button>
				</div>
			</div>
		);

	return (
		<Form
			name={name}
			summary={[
				["Storage pool", pool],
				["Size limit", size ? t("{size} GiB", { size }) : t("Unlimited")],
				["Project", project],
			]}
			submit={async (report) => {
				const result = await create<Partial<Key>>(
					path(["storage-pools", pool, "buckets"], { project }),
					{ name, description, config: compact({ size: gibibytes(size) }) },
					report,
				);
				let key = result?.["access-key"] ? (result as Key) : undefined;
				key ??= (
					await list<Key>(
						path(["storage-pools", pool, "buckets", name, "keys"], {
							project,
							recursion: "1",
						}),
					)
				)[0];
				return (away) => {
					if (away || !key) show();
					else setMade(key);
				};
			}}
		>
			<Identity
				beside={projectField}
				description={description}
				onDescription={setDescription}
			>
				<Field label={t("Name")}>
					<NameInput
						minLength={3}
						maxLength={63}
						pattern="[a-z0-9][a-z0-9.\-]{2,62}"
						data-hint={t(
							"3 to 63 lowercase letters, digits, dots or hyphens, starting with a letter or digit",
						)}
						autoCapitalize="none"
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
			</Identity>
			<Section title="Storage">
				<Choose
					label={t("Storage pool")}
					span="half"
					value={pool}
					onChange={setPool}
					options={pools?.map((item) => item.name)}
				/>
				<Field label={t("Size (GiB)")} span="half">
					<NumberInput
						decimal
						placeholder={t("Unlimited")}
						value={size}
						onValue={setSize}
					/>
				</Field>
			</Section>
		</Form>
	);
}
