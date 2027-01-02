// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { path } from "@/create/api";
import { translate, useT } from "@/i18n";
import { list } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { Copy } from "@/layout/controls";
import { type Column, DataTable } from "@/layout/data-table";
import { PageHeader } from "@/layout/page-header";
import { Empty, LoadError, RefreshButton } from "@/monitoring/panels";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import { destroy, readText } from "./editing/api.ts";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { RowsEditor, type Spec, Tabs } from "./editing/parts.tsx";
import { Failure, Label, Lines } from "./editing/ui.tsx";
import { inUse } from "./kept.ts";
import { Rename } from "./rename.tsx";
import { ResourcePage } from "./resource-page.tsx";
import { useResource } from "./use-resource.ts";
import { UsedByCell } from "./used-by.tsx";
import { wordFor } from "./words.ts";

interface Acl {
	name: string;
	project: string;
	description: string;
	config: Record<string, string> | null;
	ingress: Rule[] | null;
	egress: Rule[] | null;
	used_by: string[] | null;
}

interface Rule {
	action?: string;
	description?: string;
	state?: string;
	protocol?: string;
	source?: string;
	destination?: string;
	source_port?: string;
	destination_port?: string;
	icmp_type?: string;
	icmp_code?: string;
}

const ruleSpecs: Spec[] = [
	{
		key: "action",
		label: "Action",
		options: ["allow", "reject", "drop"],
		required: true,
	},
	{
		key: "state",
		label: "State",
		options: ["enabled", "disabled", "logged"],
		required: true,
	},
	{
		key: "protocol",
		label: "Protocol",
		options: ["", "tcp", "udp", "icmp4", "icmp6"],
	},
	{ key: "source", label: "Source", placeholder: "Any" },
	{ key: "destination", label: "Destination", placeholder: "Any" },
	{ key: "source_port", label: "Source port", placeholder: "Any" },
	{
		key: "destination_port",
		label: "Destination port",
		placeholder: "Any",
	},
	{ key: "icmp_type", label: "ICMP type", placeholder: "Any" },
	{ key: "icmp_code", label: "ICMP code", placeholder: "Any" },
	{ key: "description", label: "Description", wide: true },
];

const readAcls = (scope: ResourceScope, signal: AbortSignal) => {
	const query = new URLSearchParams({ recursion: "1" });
	if (scope.allProjects) query.set("all-projects", "true");
	else if (scope.project) query.set("project", scope.project);
	return list<Acl>(`/1.0/network-acls?${query}`, signal);
};

const readAddressSets = (scope: ResourceScope, signal: AbortSignal) => {
	const query = new URLSearchParams({ recursion: "1" });
	if (scope.allProjects) query.set("all-projects", "true");
	else if (scope.project) query.set("project", scope.project);
	return list<AddressSet>(`/1.0/network-address-sets?${query}`, signal);
};

const removeScoped =
	(kind: "network-acls" | "network-address-sets" | "network-zones") =>
	({ name, project }: { name: string; project: string }) =>
		destroy(path([kind, name], { project }));

function Log({ url }: { url: string }) {
	const t = useT();
	const { data, error, refresh } = useLoad(url, (signal) =>
		readText(url, signal),
	);
	return (
		<div className="space-y-3">
			<div className="flex justify-end">
				<RefreshButton onRefresh={refresh} />
			</div>
			{error && <Failure>{error}</Failure>}
			{!data && !error && <Lines />}
			{data && (
				<pre className="log">{data.trim() || t("No log entries yet")}</pre>
			)}
		</div>
	);
}

/** Rules keep only the fields that were filled. */
const rules = (list: Rule[] | null) =>
	(list ?? []).map((rule) =>
		Object.fromEntries(
			Object.entries(rule).filter(
				([, value]) => value !== undefined && value !== "",
			),
		),
	);

export function AclsPage() {
	const t = useT();
	const keys = useKeys("network_acl");
	const columns: Column<Acl>[] = [
		{ key: "name", label: "Name", value: (acl) => acl.name },
		{
			key: "description",
			label: "Description",
			clip: true,
			card: "line",
			value: (acl) => acl.description || undefined,
		},
		{
			key: "rules",
			label: "Rules",
			value: (acl) => (acl.ingress?.length ?? 0) + (acl.egress?.length ?? 0),
			align: "right",
		},
		{
			key: "project",
			label: "Project",
			value: (acl) => acl.project,
			priority: 2,
		},
		{
			key: "used",
			label: t("Used by"),
			value: (acl) => acl.used_by?.length ?? 0,
			align: "right",
			cell: (acl) => <UsedByCell paths={acl.used_by} label={acl.name} />,
		},
	];
	return (
		<ResourcePage<Acl>
			title={t("ACLs")}
			kind="acl"
			empty={{
				title: t("No ACL yet"),
				help: t("An ACL filters traffic entering and leaving a network."),
			}}
			creates="acl"
			read={readAcls}
			columns={columns}
			rowKey={(acl) => `${acl.project}/${acl.name}`}
			rowLabel={(acl) => acl.name}
			full
			details={(acl) => [["Project", acl.project]]}
			usedBy={(acl) => acl.used_by}
			remove={removeScoped("network-acls")}
			blocked={(acl) => inUse(acl.used_by)}
			editor={(acl, { refresh, open }) => {
				const url = path(["network-acls", acl.name], { project: acl.project });
				return (
					<div className="space-y-5">
						{!acl.used_by?.length && (
							<Rename
								url={url}
								name={acl.name}
								done={(next) => {
									refresh();
									open(`${acl.project}/${next}`);
								}}
							/>
						)}
						<Tabs
							tabs={[
								{
									label: "Configuration",
									content: (
										<Definition<Acl>
											url={url}
											partial
											writable={["description", "config", "ingress", "egress"]}
											keys={keys}
											onSaved={refresh}
										>
											{(draft, change) => (
												<>
													<RowsEditor
														label={t("Ingress rules")}
														noun="Rule"
														specs={ruleSpecs}
														value={draft.ingress}
														blank={{ action: "allow", state: "enabled" }}
														onChange={(ingress) =>
															change({ ingress: rules(ingress) })
														}
													/>
													<RowsEditor
														label={t("Egress rules")}
														noun="Rule"
														specs={ruleSpecs}
														value={draft.egress}
														blank={{ action: "allow", state: "enabled" }}
														onChange={(egress) =>
															change({ egress: rules(egress) })
														}
													/>
												</>
											)}
										</Definition>
									),
								},
								{
									label: "Log",
									content: (
										<Log
											url={path(["network-acls", acl.name, "log"], {
												project: acl.project,
											})}
										/>
									),
								},
							]}
						/>
					</div>
				);
			}}
		/>
	);
}

interface AddressSet {
	name: string;
	project: string;
	description: string;
	config: Record<string, string> | null;
	addresses: string[] | null;
	used_by: string[] | null;
}

export function AddressSetsPage() {
	const t = useT();
	const keys = useKeys("network_address_set");
	const columns: Column<AddressSet>[] = [
		{ key: "name", label: "Name", value: (set) => set.name },
		{
			key: "description",
			label: "Description",
			clip: true,
			card: "line",
			value: (set) => set.description || undefined,
		},
		{
			key: "addresses",
			label: "Addresses",
			value: (set) => set.addresses?.length ?? 0,
			align: "right",
		},
		{
			key: "project",
			label: "Project",
			value: (set) => set.project,
			priority: 2,
		},
	];
	return (
		<ResourcePage<AddressSet>
			title={t("Address sets")}
			kind="address-set"
			empty={{
				title: t("No address set yet"),
				help: t("An address set groups addresses for ACL rules and networks."),
			}}
			creates="address-set"
			read={readAddressSets}
			columns={columns}
			rowKey={(set) => `${set.project}/${set.name}`}
			rowLabel={(set) => set.name}
			full
			details={(set) => [["Project", set.project]]}
			usedBy={(set) => set.used_by}
			remove={removeScoped("network-address-sets")}
			blocked={(set) => inUse(set.used_by)}
			editor={(set, { refresh, open }) => {
				const url = path(["network-address-sets", set.name], {
					project: set.project,
				});
				return (
					<div className="space-y-5">
						{!set.used_by?.length && (
							<Rename
								url={url}
								name={set.name}
								done={(next) => {
									refresh();
									open(`${set.project}/${next}`);
								}}
							/>
						)}
						<Definition<AddressSet>
							url={url}
							partial
							writable={["description", "config", "addresses"]}
							keys={keys}
							onSaved={refresh}
						>
							{(draft, change) => (
								<label className="field block">
									<Label>{t("Addresses")}</Label>
									<textarea
										spellCheck={false}
										rows={Math.max(3, draft.addresses?.length ?? 0)}
										className="input font-mono"
										placeholder={t("One address or CIDR per line")}
										value={(draft.addresses ?? []).join("\n")}
										onChange={(event) =>
											change({
												addresses: event.target.value
													.split("\n")
													.map((line) => line.trim())
													.filter(Boolean),
											})
										}
									/>
								</label>
							)}
						</Definition>
					</div>
				);
			}}
		/>
	);
}

interface Zone {
	name: string;
	project: string;
	description: string;
	config: Record<string, string> | null;
	used_by: string[] | null;
}

interface Entry {
	type: string;
	value: string;
	ttl?: number;
}

interface ZoneRecord {
	name: string;
	description: string;
	config: Record<string, string> | null;
	entries: Entry[] | null;
}

const dnsTypes = [
	"A",
	"AAAA",
	"CAA",
	"CNAME",
	"DNSKEY",
	"HTTPS",
	"MX",
	"NAPTR",
	"NS",
	"PTR",
	"SRV",
	"SVCB",
	"TXT",
];

const entrySpecs: Spec[] = [
	{ key: "type", label: "Type", options: dnsTypes, required: true },
	{ key: "value", label: "Value", required: true },
	{ key: "ttl", label: "TTL", kind: "number", placeholder: "Default" },
];

const readZones = (scope: ResourceScope, signal: AbortSignal) => {
	const query = new URLSearchParams({ recursion: "1" });
	if (scope.allProjects) query.set("all-projects", "true");
	else if (scope.project) query.set("project", scope.project);
	return list<Zone>(`/1.0/network-zones?${query}`, signal);
};

const recordColumns: Column<ZoneRecord>[] = [
	{ key: "name", label: "Name", value: (record) => record.name },
	{
		key: "type",
		label: "Type",
		card: "side",
		value: (record) =>
			[...new Set((record.entries ?? []).map(({ type }) => type))].join(", ") ||
			undefined,
	},
	{
		key: "value",
		label: "Value",
		clip: true,
		card: "line",
		value: (record) =>
			(record.entries ?? []).map(({ value }) => value).join(", ") || undefined,
	},
	{
		key: "description",
		label: "Description",
		priority: 2,
		clip: true,
		value: (record) => record.description || undefined,
	},
];

function Records({ zone }: { zone: Zone }) {
	const t = useT();
	const url = path(["network-zones", zone.name, "records"], {
		project: zone.project,
	});
	const [base, query] = url.split("?");
	return (
		<Collection<ZoneRecord>
			label={t("Records")}
			noun="Record"
			url={url}
			columns={recordColumns}
			id={(record) => record.name}
			create={{
				fields: (
					<label className="field block">
						<Label>{t("Name")}</Label>
						<input name="name" required spellCheck={false} className="input" />
					</label>
				),
				body: (form) => ({ name: String(form.get("name")), entries: [] }),
			}}
			editor={(record, refresh) => (
				<Definition<ZoneRecord>
					url={`${base}/${encodeURIComponent(record.name)}${query ? `?${query}` : ""}`}
					writable={["description", "config", "entries"]}
					onSaved={refresh}
				>
					{(draft, change) => (
						<RowsEditor
							label={t("Entries")}
							noun="Entry"
							specs={entrySpecs}
							value={draft.entries}
							blank={{ type: "A", value: "" }}
							onChange={(entries) => change({ entries })}
						/>
					)}
				</Definition>
			)}
		/>
	);
}

export function ZonesPage() {
	const t = useT();
	const keys = useKeys("network_zone");
	const columns: Column<Zone>[] = [
		{ key: "name", label: "Name", value: (zone) => zone.name },
		{
			key: "description",
			label: "Description",
			clip: true,
			card: "line",
			value: (zone) => zone.description || undefined,
		},
		{
			key: "project",
			label: "Project",
			value: (zone) => zone.project,
			priority: 2,
		},
		{
			key: "used",
			label: t("Used by"),
			value: (zone) => zone.used_by?.length ?? 0,
			align: "right",
			cell: (zone) => <UsedByCell paths={zone.used_by} label={zone.name} />,
		},
	];
	return (
		<ResourcePage<Zone>
			title={t("Zones")}
			kind="zone"
			empty={{
				title: t("No zone yet"),
				help: t("A zone holds the DNS records of a network."),
			}}
			creates="zone"
			read={readZones}
			columns={columns}
			rowKey={(zone) => `${zone.project}/${zone.name}`}
			rowLabel={(zone) => zone.name}
			full
			details={(zone) => [["Project", zone.project]]}
			usedBy={(zone) => zone.used_by}
			remove={removeScoped("network-zones")}
			blocked={(zone) => inUse(zone.used_by)}
			editor={(zone, { refresh }) => (
				<Tabs
					tabs={[
						{
							label: "Configuration",
							content: (
								<Definition<Zone>
									url={path(["network-zones", zone.name], {
										project: zone.project,
									})}
									partial
									writable={["description", "config"]}
									keys={keys}
									onSaved={refresh}
								/>
							),
						},
						{ label: "Records", content: <Records zone={zone} /> },
					]}
				/>
			)}
		/>
	);
}

interface Integration {
	name: string;
	type: string;
	description: string;
	config: Record<string, string> | null;
	used_by: string[] | null;
}

const readIntegrations = (signal: AbortSignal) =>
	list<Integration>("/1.0/network-integrations?recursion=1", signal);

export function IntegrationsPage() {
	const t = useT();
	const keys = useKeys("network_integration");
	const columns: Column<Integration>[] = [
		{ key: "name", label: "Name", value: (item) => item.name },
		{
			key: "type",
			label: "Type",
			value: (item) => item.type,
			card: "side",
		},
		{
			key: "description",
			label: "Description",
			clip: true,
			card: "line",
			value: (item) => item.description || undefined,
		},
		{
			key: "used",
			label: t("Used by"),
			value: (item) => item.used_by?.length ?? 0,
			align: "right",
			cell: (item) => <UsedByCell paths={item.used_by} label={item.name} />,
		},
	];
	return (
		<ResourcePage<Integration>
			title={t("Integrations")}
			kind="integration"
			empty={{
				title: t("No integration yet"),
				help: t("An integration connects a network to an external service."),
			}}
			creates="integration"
			read={(_scope, signal) => readIntegrations(signal)}
			columns={columns}
			rowKey={(item) => item.name}
			rowLabel={(item) => item.name}
			full
			details={(item) => [["Type", item.type]]}
			usedBy={(item) => item.used_by}
			remove={(item) => destroy(path(["network-integrations", item.name]))}
			blocked={(item) => inUse(item.used_by)}
			editor={(item, { refresh, open }) => {
				const url = path(["network-integrations", item.name]);
				return (
					<div className="space-y-5">
						{!item.used_by?.length && (
							<Rename
								url={url}
								name={item.name}
								done={(next) => {
									refresh();
									open(next);
								}}
							/>
						)}
						<Definition<Integration>
							url={url}
							partial
							writable={["description", "config"]}
							keys={keys}
							onSaved={refresh}
						/>
					</div>
				);
			}}
		/>
	);
}

interface Allocation {
	addresses: string;
	hwaddr: string;
	nat: boolean;
	type: string;
	used_by: string;
	network: string;
	project: string;
}

const allocationColumns: Column<Allocation>[] = [
	{ key: "network", label: "Network", value: (item) => item.network },
	{
		key: "project",
		label: "Project",
		value: (item) => item.project,
		priority: 2,
	},
	{
		key: "type",
		label: "Type",
		value: (item) => wordFor(item.type),
		card: "side",
	},
	{
		key: "addresses",
		label: "Address",
		card: "line",
		value: (item) => item.addresses,
		cell: (item) => (
			<span className="inline-flex gap-2">
				{item.addresses
					.split(",")
					.filter(Boolean)
					.map((address) => (
						<Copy mono key={address} value={address} />
					))}
			</span>
		),
	},
	{
		key: "hwaddr",
		label: "MAC",
		priority: 2,
		value: (item) => item.hwaddr || undefined,
	},
	{
		key: "nat",
		label: "NAT",
		priority: 2,
		value: (item) => (item.nat ? translate("Yes") : translate("No")),
	},
	{
		key: "used_by",
		label: "Used by",
		value: (item) => (item.used_by ? 1 : 0),
		cell: (item) => (
			<UsedByCell
				paths={item.used_by ? [item.used_by] : []}
				label={item.addresses}
			/>
		),
	},
];

const readAllocations = (scope: ResourceScope, signal: AbortSignal) => {
	const query = new URLSearchParams();
	if (scope.allProjects) query.set("all-projects", "true");
	else if (scope.project) query.set("project", scope.project);
	return list<Allocation>(`/1.0/network-allocations?${query}`, signal);
};

export function AllocationsPage() {
	const t = useT();
	const { data, error, refresh } = useResource(readAllocations);
	return (
		<>
			<PageHeader title={t("Allocations")}>
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				{(data || !error) && (
					<DataTable
						label={t("Allocations")}
						loading={!data}
						rows={data ?? []}
						columns={allocationColumns}
						rowKey={(item) =>
							[
								item.network,
								item.project,
								item.addresses,
								item.hwaddr,
								item.used_by,
							].join("/")
						}
						rowLabel={(item) => item.addresses}
						empty={
							<Empty>
								<span className="block font-medium text-foreground">
									{t("No allocations yet")}
								</span>
								<span className="mt-1 block text-[13px]">
									{t("Allocations reserve addresses on a network.")}
								</span>
							</Empty>
						}
					/>
				)}
			</div>
		</>
	);
}
