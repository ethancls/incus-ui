// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { CheckIcon, CopyIcon } from "@/layout/icons";
import { scopedKey } from "../resources/columns.tsx";
import { create, list, path } from "./api.ts";
import { compact, gibibytes, useLead, usePools } from "./common.ts";
import { Advanced, Field, Form, Input, Select, useProject } from "./form.tsx";
import { announceCreated } from "./store.ts";

interface Key {
	"access-key": string;
	"secret-key": string;
}

function Secret({ label, value }: { label: string; value: string }) {
	const [copied, setCopied] = useState(false);
	const Icon = copied ? CheckIcon : CopyIcon;
	return (
		<div>
			<p className="text-[13px] text-muted-foreground">{label}</p>
			<div className="mt-1 flex items-center gap-2">
				<code className="min-w-0 flex-1 break-all">{value}</code>
				<button
					type="button"
					aria-label={`Copy ${label.toLowerCase()}`}
					className="icon-button"
					onClick={() =>
						navigator.clipboard.writeText(value).then(() => setCopied(true))
					}
				>
					<Icon className="size-4" />
				</button>
			</div>
		</div>
	);
}

export function BucketForm() {
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [size, setSize] = useState("");
	const [description, setDescription] = useState("");
	const [chosen, setPool] = useState("");
	const [made, setMade] = useState<Key>();
	const pools = usePools().data;
	const pool = chosen || (pools?.[0]?.name ?? "");
	const show = () =>
		lead(project, "storage/buckets", {
			item: scopedKey({ project, pool, name }),
		});

	if (made)
		return (
			<div className="flex min-h-0 flex-1 flex-col text-sm">
				<div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
					<p>Save these keys now, they are shown only once.</p>
					<Secret label="Access key" value={made["access-key"]} />
					<Secret label="Secret key" value={made["secret-key"]} />
				</div>
				<div className="flex justify-end border-t p-4">
					<button type="button" onClick={show} className="primary">
						Done
					</button>
				</div>
			</div>
		);

	return (
		<Form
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
				return () => {
					if (!key) return show();
					announceCreated();
					setMade(key);
				};
			}}
		>
			<Field label="Name">
				<Input
					autoFocus
					required
					minLength={3}
					maxLength={63}
					pattern="[a-z0-9][a-z0-9.\-]+[a-z0-9]"
					title="Lowercase letters, digits, dots and hyphens"
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Field label="Storage pool">
				<Select required value={pool} onChange={(e) => setPool(e.target.value)}>
					{pools?.map((item) => (
						<option key={item.name}>{item.name}</option>
					))}
				</Select>
			</Field>
			<Field label="Size (GiB)">
				<Input
					type="number"
					min={0.125}
					step="any"
					placeholder="Unlimited"
					value={size}
					onChange={(event) => setSize(event.target.value)}
				/>
			</Field>
			{projectField}
			<Advanced>
				<Field label="Description">
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</Field>
			</Advanced>
		</Form>
	);
}
