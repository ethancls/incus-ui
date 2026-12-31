// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { translate, useT } from "@/i18n";
import {
	type InstanceDetail,
	instancePath,
	json,
	lastSegment,
	list,
	run,
} from "@/instance/api";
import { DrawerForm, Failure, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import {
	AddButton,
	Checkbox,
	ConfirmDialog,
	Drawer,
	Glyph,
} from "@/layout/controls";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import { DeleteIcon } from "@/layout/icons";
import { JsonInput } from "@/layout/json";
import { request } from "@/monitoring/api";
import { Empty } from "@/monitoring/panels";
import { segment } from "../api.ts";
import { Labelled } from "../form.tsx";

interface Variable {
	guid: string;
	name: string;
	attributes: string[] | null;
	data?: unknown;
	/** Base64. */
	binary: string;
}

interface VariableDetail {
	attributes: string[] | null;
	data?: unknown;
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
		throw new Error(
			translate("Enter the value as pairs of hexadecimal digits."),
		);
	return Uint8Array.from(digits.match(/../g) ?? [], (pair) =>
		Number.parseInt(pair, 16),
	);
}

const namespaceLabel = (guid: string) =>
	guid === global ? translate("Global") : guid.split("-")[0];

const path = (instance: InstanceDetail, guid: string, name: string) =>
	instancePath(instance, `/nvram/${segment(guid)}/${segment(name)}`);

function VariableForm({
	instance,
	guid,
	variable,
	onClose,
	onDone,
}: {
	instance: InstanceDetail;
	guid: string;
	variable?: Variable;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	// Incus reads structured values only for the variables it knows.
	const structured = variable?.data !== undefined;
	const held = variable?.attributes ?? usual;
	return (
		<DrawerForm
			title={variable?.name ?? t("New variable")}
			submit={t("Save")}
			whenChanged={!!variable}
			onClose={onClose}
			onSubmit={async (form) => {
				const value = String(form.get("value"));
				const attributes = form.getAll("attribute").map(String);
				const url = path(
					instance,
					guid,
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
				<Labelled label={t("Name")}>
					<input
						name="name"
						required
						aria-label={t("Name")}
						className="input"
					/>
				</Labelled>
			)}
			<Labelled
				label={structured ? t("Value (JSON)") : t("Value (hexadecimal)")}
			>
				{structured ? (
					<JsonInput
						name="value"
						aria-label={t("Value")}
						defaultValue={JSON.stringify(variable?.data, null, 2)}
					/>
				) : (
					<textarea
						name="value"
						rows={8}
						aria-label={t("Value")}
						spellCheck={false}
						defaultValue={toHex(variable?.binary ?? "")}
						className="input font-mono"
					/>
				)}
			</Labelled>
			<Labelled label={t("Attributes")}>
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
		</DrawerForm>
	);
}

function Editor({
	instance,
	guid,
	name,
	onClose,
	onDone,
}: {
	instance: InstanceDetail;
	guid: string;
	name?: string;
	onClose(): void;
	onDone(): void;
}) {
	const editing = name !== undefined;
	const url = editing ? path(instance, guid, name) : "";
	const detail = useLoad(url, async (signal) => {
		if (!editing || !name) return undefined;
		const { metadata } = await request<VariableDetail>(url, { signal });
		return metadata;
	});
	if (!editing)
		return (
			<VariableForm
				instance={instance}
				guid={guid}
				onClose={onClose}
				onDone={onDone}
			/>
		);
	if (detail.error)
		return (
			<Drawer title={name} open onClose={onClose}>
				<Failure>{detail.error}</Failure>
			</Drawer>
		);
	if (!detail.data)
		return (
			<Drawer title={name} open onClose={onClose}>
				<Lines />
			</Drawer>
		);
	return (
		<VariableForm
			instance={instance}
			guid={guid}
			variable={{ ...detail.data, guid, name }}
			onClose={onClose}
			onDone={onDone}
		/>
	);
}

function NamespaceView({
	instance,
	guid,
	onBack,
}: {
	instance: InstanceDetail;
	guid: string;
	onBack(): void;
}) {
	const t = useT();
	const url = instancePath(instance, `/nvram/${segment(guid)}`);
	const { data, error, refresh } = useLoad(url, async (signal) =>
		(await list<string>(url, signal)).map((url) => lastSegment(url)),
	);
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [editing, setEditing] = useState<{ name?: string }>();
	const [removing, setRemoving] = useState<string>();
	const [removingMany, setRemovingMany] = useState<string[]>();
	const term = search.trim().toLowerCase();
	const rows = (data ?? []).filter((name) => name.toLowerCase().includes(term));
	const chosen = rows.filter((name) => selected.has(name));
	const columns: Column<string>[] = [
		{
			key: "name",
			label: "Name",
			value: (name) => name,
			cell: (name) => (
				<button
					type="button"
					className="item-link"
					onClick={() => setEditing({ name })}
				>
					{name}
					<Glyph name="open" />
				</button>
			),
		},
	];
	return (
		<div className="space-y-3">
			{error && <Failure>{error}</Failure>}
			<div className="flex flex-wrap items-center gap-2">
				<button type="button" className="control" onClick={onBack}>
					{t("All namespaces")}
				</button>
				<AddButton onClick={() => setEditing({})}>
					{t("Add variable")}
				</AddButton>
				<div className="ml-auto flex items-center gap-2">
					{chosen.length > 0 && (
						<button
							type="button"
							onClick={() => setRemovingMany(chosen)}
							className="row inline-flex h-9 items-center gap-2 px-3 text-sm"
						>
							<DeleteIcon className="size-4 text-muted-foreground" />
							{t("Delete")} {chosen.length}
						</button>
					)}
					<SearchField
						label={t("Search variables")}
						value={search}
						onChange={setSearch}
					/>
				</div>
			</div>
			{!data && !error && <Lines />}
			{data && (
				<DataTable
					label={t("UEFI variables")}
					empty={
						<Empty>
							{data.length ? t("No match") : t("No variable in this namespace")}
						</Empty>
					}
					rows={rows}
					columns={columns}
					rowKey={(name) => name}
					rowLabel={(name) => name}
					selected={selected}
					onSelect={setSelected}
					actions={(name) => (
						<div className="flex justify-end">
							<IconAction
								label={t("Delete {name}", { name: name })}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(name)}
							/>
						</div>
					)}
				/>
			)}
			{editing && (
				<Editor
					key={editing.name ?? "new"}
					instance={instance}
					guid={guid}
					name={editing.name}
					onClose={() => setEditing(undefined)}
					onDone={() => {
						setEditing(undefined);
						refresh();
					}}
				/>
			)}
			{removing && (
				<ConfirmDialog
					title={t("Delete {removing}?", { removing: removing })}
					submit={t("Delete")}
					onClose={() => setRemoving(undefined)}
					onConfirm={async () => {
						await run(path(instance, guid, removing), { method: "DELETE" });
						refresh();
					}}
				>
					<p className="text-muted-foreground">
						{t("This UEFI variable is removed from the virtual machine.")}
					</p>
				</ConfirmDialog>
			)}
			{removingMany && (
				<ConfirmDialog
					title={t("Delete {length} variables?", {
						length: removingMany.length,
					})}
					submit={t("Delete")}
					onClose={() => setRemovingMany(undefined)}
					onConfirm={async () => {
						await run(
							instancePath(instance, "/nvram"),
							json("PATCH", {
								[guid]: Object.fromEntries(
									removingMany.map((name) => [name, null]),
								),
							}),
						);
						setSelected(new Set());
						refresh();
					}}
				>
					<p className="text-muted-foreground">
						{t("These UEFI variables are removed from the virtual machine.")}
					</p>
				</ConfirmDialog>
			)}
		</div>
	);
}

export function Nvram({ instance }: { instance: InstanceDetail }) {
	const t = useT();
	const url = instancePath(instance, "/nvram?recursion=1");
	const { data, error } = useLoad(url, async (signal) => {
		const { metadata } = await request<Record<string, string[]> | null>(url, {
			signal,
		});
		return Object.entries(metadata ?? {}).map(([guid, names]) => ({
			guid,
			count: names.length,
		}));
	});
	const [guid, setGuid] = useState<string>();
	if (guid)
		return (
			<NamespaceView
				key={guid}
				instance={instance}
				guid={guid}
				onBack={() => setGuid(undefined)}
			/>
		);
	const columns: Column<{ guid: string; count: number }>[] = [
		{
			key: "namespace",
			label: "Namespace",
			value: ({ guid }) => namespaceLabel(guid),
			cell: ({ guid }) => (
				<button
					type="button"
					className="item-link"
					title={guid}
					onClick={() => setGuid(guid)}
				>
					{namespaceLabel(guid)}
					<Glyph name="open" />
				</button>
			),
		},
		{
			key: "variables",
			label: "Variables",
			card: "side",
			align: "right",
			value: ({ count }) => count,
			cell: ({ count }) => <span className="tabular-nums">{count}</span>,
		},
	];
	return (
		<div className="space-y-3">
			{error && <Failure>{error}</Failure>}
			{!data && !error && <Lines />}
			{data && (
				<DataTable
					label={t("UEFI namespaces")}
					empty={<Empty>{t("No namespace yet")}</Empty>}
					rows={data}
					columns={columns}
					rowKey={({ guid }) => guid}
					rowLabel={({ guid }) => guid}
				/>
			)}
		</div>
	);
}
