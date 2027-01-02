// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useClustered } from "@/cluster/api";
import { useT } from "@/i18n";
import { Info } from "@/layout/controls";
import { compact, gibibytes, useLead } from "./common.ts";
import {
	Choose,
	Field,
	Form,
	Identity,
	Input,
	NameInput,
	NumberInput,
	Section,
	TextArea,
} from "./form.tsx";
import { createOnMembers } from "./members.ts";
import { useEnvironment } from "./server.ts";

/** One "key=value" per line. */
const parse = (text: string) =>
	Object.fromEntries(
		text
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.includes("="))
			.map((line) => {
				const at = line.indexOf("=");
				return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
			}),
	);

export function PoolForm() {
	const t = useT();
	const lead = useLead();
	const clustered = useClustered();
	const [name, setName] = useState("");
	const [chosen, setDriver] = useState("");
	const [size, setSize] = useState("");
	const [source, setSource] = useState("");
	const [description, setDescription] = useState("");
	const [extra, setExtra] = useState("");
	const drivers = useEnvironment()?.storage_supported_drivers;
	const driver = chosen || (drivers?.[0]?.name ?? "");
	// A directory pool has no size of its own, and a remote one is sized remotely.
	const sized =
		driver !== "dir" && !drivers?.find((item) => item.name === driver)?.remote;

	return (
		<Form
			name={name}
			summary={[
				["Driver", driver],
				[
					"Size",
					sized ? (size ? t("{size} GiB", { size }) : t("Default")) : undefined,
				],
				["Source", source || t("Automatic")],
			]}
			submit={async (report) => {
				await createOnMembers(
					"storage-pools",
					{
						name,
						driver,
						description,
						config: compact({
							source,
							size: sized ? gibibytes(size) : undefined,
							...parse(extra),
						}),
					},
					report,
				);
				return () => lead(undefined, "storage-pools", { pool: name });
			}}
		>
			<Identity description={description} onDescription={setDescription}>
				<Field label={t("Name")}>
					<NameInput
						pattern="[a-zA-Z0-9._\-]+"
						data-hint={t("Letters, digits, dots, hyphens and underscores")}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
			</Identity>
			<Section title="Storage">
				<Choose
					label={t("Driver")}
					info={
						<Info about="storage drivers" page="reference/storage_drivers/">
							{t(
								"How the pool stores data. This lists the drivers your server supports.",
							)}
						</Info>
					}
					value={driver}
					onChange={setDriver}
					options={drivers?.map((item) => item.name)}
				/>
				<Field label={clustered ? t("Size per member (GiB)") : t("Size (GiB)")}>
					<NumberInput
						decimal
						disabled={!sized}
						placeholder={sized ? t("Default") : t("None")}
						value={sized ? size : ""}
						onValue={setSize}
					/>
				</Field>
				<Field label={t("Source")} span={2}>
					<Input value={source} onChange={(e) => setSource(e.target.value)} />
				</Field>
				<Field label={t("Configuration")} span="full">
					<TextArea
						rows={4}
						placeholder="key=value"
						value={extra}
						onChange={(event) => setExtra(event.target.value)}
					/>
				</Field>
			</Section>
		</Form>
	);
}
