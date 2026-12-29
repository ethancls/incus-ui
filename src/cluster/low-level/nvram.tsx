// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { type InstanceDetail, instancePath, json, run } from "@/instance/api";
import { Failure, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { AddButton, Checkbox } from "@/layout/controls";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import { DeleteIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import { Empty } from "@/monitoring/panels";
import { segment } from "../api.ts";
import { FormDialog, Labelled } from "../form.tsx";

interface Variable {
	guid: string;
	name: string;
	attributes: string[] | null;
	data?: unknown;
	/** Base64. */
	binary: string;
}

/** The bit of each attribute, which a raw write takes as one number. */
const attributeBits: Record<string, number> = {
	NON_VOLATILE: 1,
	BOOTSERVICE_ACCESS: 2,
	RUNTIME_ACCESS: 4,
	HARDWARE_ERROR_RECORD: 8,
	AUTHENTICATED_WRITE_ACCESS: 16,
	TIME_BASED_AUTHENTICATED_WRITE_ACCESS: 32,
	APPEND_WRITE: 64,
};
const usual = ["NON_VOLATILE", "BOOTSERVICE_ACCESS", "RUNTIME_ACCESS"];
const global = "8be4df61-93ca-11d2-aa0d-00e098032b8c";

const toHex = (base64: string) =>
	Array.from(atob(base64 || ""), (char) =>
		char.charCodeAt(0).toString(16).padStart(2, "0"),
	).join(" ");

function fromHex(text: string): Uint8Array<ArrayBuffer> {
	const digits = text.replace(/\s/g, "");
	if (digits.length % 2 || /[^0-9a-f]/i.test(digits))
		throw new Error("Enter the value as pairs of hexadecimal digits.");
	return Uint8Array.from(digits.match(/../g) ?? [], (pair) =>
		Number.parseInt(pair, 16),
	);
}

const preview = ({ data, binary }: Variable) => {
	const text = data === undefined ? toHex(binary) : JSON.stringify(data);
	return text.length > 64 ? `${text.slice(0, 64)}…` : text;
};

const columns = (onOpen: (variable: Variable) => void): Column<Variable>[] => [
	{
		key: "name",
		label: "Name",
		value: (item) => item.name,
		cell: (item) => (
			<button type="button" className="item-link" onClick={() => onOpen(item)}>
				{item.name}
			</button>
		),
	},
	{
		key: "guid",
		label: "Namespace",
		value: (item) =>
			item.guid === global ? "Global" : item.guid.split("-")[0],
	},
	{
		key: "value",
		label: "Value",
		cell: (item) => (
			<code className="text-xs text-muted-foreground">{preview(item)}</code>
		),
	},
];

const path = (instance: InstanceDetail, guid: string, name: string) =>
	instancePath(instance, `/nvram/${segment(guid)}/${segment(name)}`);

function Editor({
	instance,
	variable,
	onClose,
	onDone,
}: {
	instance: InstanceDetail;
	variable?: Variable;
	onClose(): void;
	onDone(): void;
}) {
	// Incus reads structured values only for the variables it knows.
	const structured = variable?.data !== undefined;
	const held = variable?.attributes ?? usual;
	return (
		<FormDialog
			title={variable?.name ?? "New variable"}
			submit="Save"
			whenChanged={!!variable}
			size="medium"
			onClose={onClose}
			onSubmit={async (form) => {
				const value = String(form.get("value"));
				const attributes = form.getAll("attribute").map(String);
				const url = path(
					instance,
					variable?.guid ?? String(form.get("guid")),
					variable?.name ?? String(form.get("name")),
				);
				await run(
					url,
					structured
						? json("PUT", { attributes, data: JSON.parse(value) })
						: {
								method: "PUT",
								headers: {
									"Content-Type": "application/octet-stream",
									"X-Incus-attributes": String(
										attributes.reduce(
											(sum, name) => sum | (attributeBits[name] ?? 0),
											0,
										),
									),
								},
								body: fromHex(value),
							},
				);
				onDone();
			}}
		>
			{!variable && (
				<>
					<Labelled label="Namespace GUID">
						<input
							name="guid"
							required
							aria-label="Namespace GUID"
							defaultValue={global}
							className="input font-mono"
						/>
					</Labelled>
					<Labelled label="Name">
						<input name="name" required aria-label="Name" className="input" />
					</Labelled>
				</>
			)}
			<Labelled label={structured ? "Value (JSON)" : "Value (hexadecimal)"}>
				<textarea
					name="value"
					rows={8}
					aria-label="Value"
					spellCheck={false}
					defaultValue={
						structured
							? JSON.stringify(variable?.data, null, 2)
							: toHex(variable?.binary ?? "")
					}
					className="input font-mono"
				/>
			</Labelled>
			<Labelled label="Attributes">
				<div className="flex flex-wrap gap-x-4 gap-y-2">
					{[...new Set([...usual, ...held])].map((name) => (
						<Checkbox
							key={name}
							name="attribute"
							value={name}
							label={name.toLowerCase().replaceAll("_", " ")}
							defaultChecked={held.includes(name)}
						/>
					))}
				</div>
			</Labelled>
		</FormDialog>
	);
}

export function Nvram({ instance }: { instance: InstanceDetail }) {
	const url = instancePath(instance, "/nvram?recursion=2");
	const { data, error, refresh } = useLoad(url, async (signal) => {
		const { metadata } = await request<Record<
			string,
			Record<string, Omit<Variable, "guid" | "name">>
		> | null>(url, { signal });
		return Object.entries(metadata ?? {}).flatMap(([guid, variables]) =>
			Object.entries(variables).map(
				([name, variable]): Variable => ({ ...variable, guid, name }),
			),
		);
	});
	const [search, setSearch] = useState("");
	const [editing, setEditing] = useState<{ variable?: Variable }>();
	const [removing, setRemoving] = useState<Variable>();
	const term = search.trim().toLowerCase();
	return (
		<div className="space-y-3">
			{error && <Failure>{error}</Failure>}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<AddButton onClick={() => setEditing({})}>Add variable</AddButton>
				<SearchField
					label="Search variables"
					value={search}
					onChange={setSearch}
				/>
			</div>
			{!data && !error && <Lines />}
			{data && (
				<DataTable
					label="UEFI variables"
					empty={<Empty>{data.length ? "No match" : "No variable yet"}</Empty>}
					rows={data.filter((item) => item.name.toLowerCase().includes(term))}
					columns={columns((variable) => setEditing({ variable }))}
					rowKey={(item) => `${item.guid}/${item.name}`}
					rowLabel={(item) => item.name}
					actions={(item) => (
						<div className="flex justify-end">
							<IconAction
								label={`Delete ${item.name}`}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(item)}
							/>
						</div>
					)}
				/>
			)}
			{editing && (
				<Editor
					instance={instance}
					variable={editing.variable}
					onClose={() => setEditing(undefined)}
					onDone={refresh}
				/>
			)}
			{removing && (
				<FormDialog
					title={`Delete ${removing.name}?`}
					submit="Delete"
					danger
					onClose={() => setRemoving(undefined)}
					onSubmit={async () => {
						await run(path(instance, removing.guid, removing.name), {
							method: "DELETE",
						});
						refresh();
					}}
				/>
			)}
		</div>
	);
}
