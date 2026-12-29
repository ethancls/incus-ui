// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { create, path } from "./api.ts";
import { compact, gibibytes, useLead } from "./common.ts";
import { Advanced, Field, Form, Input, Select, TextArea } from "./form.tsx";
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
	const lead = useLead();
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
			submit={async (report) => {
				await create(
					path(["storage-pools"]),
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
			<Field label="Name">
				<Input
					autoFocus
					required
					pattern="[a-zA-Z0-9._\-]+"
					title="Letters, digits, dots, hyphens and underscores"
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Field label="Driver">
				<Select
					required
					value={driver}
					onChange={(e) => setDriver(e.target.value)}
				>
					{drivers?.map((item) => (
						<option key={item.name}>{item.name}</option>
					))}
				</Select>
			</Field>
			{sized && (
				<Field label="Size (GiB)">
					<Input
						type="number"
						min={1}
						step="any"
						placeholder="Default"
						value={size}
						onChange={(event) => setSize(event.target.value)}
					/>
				</Field>
			)}
			<Advanced>
				<Field label="Source">
					<Input value={source} onChange={(e) => setSource(e.target.value)} />
				</Field>
				<Field label="Description">
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</Field>
				<Field label="Configuration">
					<TextArea
						rows={4}
						placeholder="key=value"
						value={extra}
						onChange={(event) => setExtra(event.target.value)}
					/>
				</Field>
			</Advanced>
		</Form>
	);
}
