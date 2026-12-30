// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate, useT } from "@/i18n";
import { useLoad } from "@/instance/use-load";
import type { Column } from "@/layout/data-table";
import { request } from "@/monitoring/api";
import { Status } from "@/monitoring/panels";
import type { Config } from "./editing/api.ts";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { RowsEditor, type Spec, Tabs } from "./editing/parts.tsx";
import { Choice, Failure, Field, Lines } from "./editing/ui.tsx";

interface Forward {
	listen_address: string;
	description: string;
	config: Config | null;
	ports: Record<string, unknown>[] | null;
}

interface Balancer extends Forward {
	backends: Record<string, unknown>[] | null;
}

interface BalancerState {
	backend_health?: Record<
		string,
		{
			address?: string;
			ports?: { port: number; protocol: string; status: string }[] | null;
		}
	> | null;
}

function BalancerHealth({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(
		url,
		async (signal) => (await request<BalancerState>(url, { signal })).metadata,
		5000,
	);
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	const entries = Object.entries(data.backend_health ?? {});
	if (!entries.length)
		return <p className="text-muted-foreground">{t("None")}</p>;
	return (
		<dl className="grid gap-4 sm:grid-cols-2">
			{entries.map(([name, health]) => (
				<div key={name}>
					<dt className="text-[13px] text-muted-foreground">
						{health.address || name}
					</dt>
					<dd className="mt-1 break-words tabular-nums">
						{health.ports?.length
							? health.ports
									.map((port) =>
										t("{protocol} {port} {status}", {
											protocol: port.protocol,
											port: port.port,
											status: port.status,
										}),
									)
									.join(", ")
							: t("None")}
					</dd>
				</div>
			))}
		</dl>
	);
}

interface Peer {
	name: string;
	description: string;
	config: Config | null;
	status: string;
	type: string;
	target_project: string;
	target_network: string;
	target_integration: string;
}

const protocol: Spec = {
	key: "protocol",
	label: "Protocol",
	options: ["tcp", "udp"],
};
const listen: Spec = {
	key: "listen_port",
	label: "Listen port",
	placeholder: "80,443",
	required: true,
};
const note: Spec = { key: "description", label: "Description", wide: true };

const forwardPorts: Spec[] = [
	protocol,
	listen,
	{ key: "target_address", label: "Target address", required: true },
	{ key: "target_port", label: "Target port", placeholder: "Same" },
	{ key: "snat", label: "SNAT", kind: "check" },
	note,
];

const backends: Spec[] = [
	{ key: "name", label: "Name", required: true },
	{ key: "target_address", label: "Target address", required: true },
	{ key: "target_port", label: "Target port", placeholder: "Same" },
	note,
];

const balancedPorts: Spec[] = [
	protocol,
	listen,
	{
		key: "target_backend",
		label: "Backends",
		kind: "list",
		required: true,
		placeholder: "web1,web2",
		wide: true,
	},
	note,
];

function listColumns<T extends Forward>(): Column<T>[] {
	return [
		{
			key: "address",
			label: translate("Listen address"),
			value: (r) => r.listen_address,
		},
		{
			key: "ports",
			label: "Ports",
			clip: true,
			card: "line",
			value: (r) =>
				r.ports?.map((port) => port.listen_port).join(", ") ||
				translate("None"),
		},
		{
			key: "description",
			label: "Description",
			priority: 2,
			clip: true,
			value: (r) => r.description || undefined,
		},
	];
}

const address = (
	<>
		<Field label={"Listen address"}>
			<input name="listen_address" required className="input" />
		</Field>
		<Field label={"Description"}>
			<input name="description" className="input" />
		</Field>
	</>
);

export function Forwards({ url }: { url: string }) {
	const t = useT();
	const keys = useKeys("network_forward");
	const [base, query] = url.split("?");
	return (
		<Collection<Forward>
			label={t("Forwards")}
			noun="Forward"
			url={url}
			columns={listColumns<Forward>()}
			id={(row) => row.listen_address}
			create={{
				fields: (
					<>
						{address}
						<Field label={t("Default target address")}>
							<input name="target" className="input" />
						</Field>
					</>
				),
				body: (form) => ({
					listen_address: form.get("listen_address"),
					description: form.get("description"),
					config: form.get("target")
						? { target_address: form.get("target") }
						: {},
					ports: [],
				}),
			}}
			editor={(row, refresh) => (
				<Definition<Forward>
					url={`${base}/${encodeURIComponent(row.listen_address)}?${query}`}
					partial
					writable={["description", "config", "ports"]}
					keys={keys}
					onSaved={refresh}
				>
					{(draft, change) => (
						<RowsEditor
							label={t("Ports")}
							noun="Port"
							specs={forwardPorts}
							value={draft.ports}
							blank={{ protocol: "tcp" }}
							onChange={(ports) => change({ ports })}
						/>
					)}
				</Definition>
			)}
		/>
	);
}

export function Balancers({ url }: { url: string }) {
	const t = useT();
	const keys = useKeys("network_load_balancer");
	const [base, query] = url.split("?");
	return (
		<Collection<Balancer>
			label={t("Load balancers")}
			noun="Load balancer"
			url={url}
			columns={listColumns<Balancer>()}
			id={(row) => row.listen_address}
			create={{
				fields: address,
				body: (form) => ({
					listen_address: form.get("listen_address"),
					description: form.get("description"),
					config: {},
					backends: [],
					ports: [],
				}),
			}}
			editor={(row, refresh) => {
				const one = `${base}/${encodeURIComponent(row.listen_address)}${query ? `?${query}` : ""}`;
				const state = `${base}/${encodeURIComponent(row.listen_address)}/state${query ? `?${query}` : ""}`;
				return (
					<Tabs
						tabs={[
							{
								label: "Configuration",
								content: (
									<Definition<Balancer>
										url={one}
										partial
										writable={["description", "config", "backends", "ports"]}
										keys={keys}
										onSaved={refresh}
									>
										{(draft, change) => (
											<>
												<RowsEditor
													label={t("Backends")}
													noun="Backend"
													specs={backends}
													value={draft.backends}
													blank={{}}
													onChange={(next) => change({ backends: next })}
												/>
												<RowsEditor
													label={t("Ports")}
													noun="Port"
													specs={balancedPorts}
													value={draft.ports}
													blank={{ protocol: "tcp" }}
													onChange={(ports) => change({ ports })}
												/>
											</>
										)}
									</Definition>
								),
							},
							{
								label: "State",
								content: <BalancerHealth url={state} />,
							},
						]}
					/>
				);
			}}
		/>
	);
}

const peerColumns: Column<Peer>[] = [
	{ key: "name", label: "Name", value: (p) => p.name },
	{
		key: "target",
		label: "Target",
		card: "line",
		value: (p) =>
			p.target_integration ||
			[p.target_project, p.target_network].filter(Boolean).join("/") ||
			undefined,
	},
	{
		key: "status",
		label: "Status",
		card: "side",
		brief: (p) => <Status pill status={p.status} />,
		value: (p) => p.status || undefined,
		cell: (p) => (p.status ? <Status status={p.status} /> : translate("None")),
	},
];

export function Peers({ url }: { url: string }) {
	const t = useT();
	const [base, query] = url.split("?");
	return (
		<Collection<Peer>
			label={t("Peers")}
			noun="Peer"
			url={url}
			columns={peerColumns}
			id={(row) => row.name}
			create={{
				fields: (
					<>
						<Field label={t("Name")}>
							<input name="name" required className="input" />
						</Field>
						<Choice
							label={t("Type")}
							name="type"
							defaultValue="local"
							values={[
								{ value: "local", label: t("Local network") },
								{ value: "remote", label: "Integration" },
							]}
						/>
						<Field label={t("Target project")}>
							<input name="target_project" className="input" />
						</Field>
						<Field label={t("Target network")}>
							<input name="target_network" className="input" />
						</Field>
						<Field label={t("Target integration")}>
							<input name="target_integration" className="input" />
						</Field>
						<Field label={t("Description")}>
							<input name="description" className="input" />
						</Field>
					</>
				),
				body: (form) =>
					Object.fromEntries(
						[...form.entries()].filter(([, value]) => value !== ""),
					),
			}}
			editor={(row, refresh) => (
				<Definition<Peer>
					url={`${base}/${encodeURIComponent(row.name)}?${query}`}
					writable={["description", "config"]}
					onSaved={refresh}
				/>
			)}
		/>
	);
}
