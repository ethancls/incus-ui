// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Column } from "@/layout/data-table";
import type { Config } from "./editing/api.ts";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { RowsEditor, type Spec } from "./editing/parts.tsx";
import { Choice, Field } from "./editing/ui.tsx";

interface Forward {
	listen_address: string;
	description: string;
	config: Config | null;
	ports: Record<string, unknown>[] | null;
}

interface Balancer extends Forward {
	backends: Record<string, unknown>[] | null;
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
			label: "Listen address",
			value: (r) => r.listen_address,
		},
		{
			key: "ports",
			label: "Ports",
			value: (r) =>
				r.ports?.map((port) => port.listen_port).join(", ") || "None",
		},
		{
			key: "description",
			label: "Description",
			value: (r) => r.description || undefined,
		},
	];
}

const address = (
	<>
		<Field label="Listen address">
			<input name="listen_address" required className="input" />
		</Field>
		<Field label="Description">
			<input name="description" className="input" />
		</Field>
	</>
);

export function Forwards({ url }: { url: string }) {
	const keys = useKeys("network_forward");
	const [base, query] = url.split("?");
	return (
		<Collection<Forward>
			label="Forwards"
			noun="Forward"
			url={url}
			columns={listColumns<Forward>()}
			id={(row) => row.listen_address}
			create={{
				fields: (
					<>
						{address}
						<Field label="Default target address">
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
					writable={["description", "config", "ports"]}
					keys={keys}
					onSaved={refresh}
				>
					{(draft, change) => (
						<RowsEditor
							label="Ports"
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
	const keys = useKeys("network_load_balancer");
	const [base, query] = url.split("?");
	return (
		<Collection<Balancer>
			label="Load balancers"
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
			editor={(row, refresh) => (
				<Definition<Balancer>
					url={`${base}/${encodeURIComponent(row.listen_address)}?${query}`}
					writable={["description", "config", "backends", "ports"]}
					keys={keys}
					onSaved={refresh}
				>
					{(draft, change) => (
						<>
							<RowsEditor
								label="Backends"
								noun="Backend"
								specs={backends}
								value={draft.backends}
								blank={{}}
								onChange={(next) => change({ backends: next })}
							/>
							<RowsEditor
								label="Ports"
								noun="Port"
								specs={balancedPorts}
								value={draft.ports}
								blank={{ protocol: "tcp" }}
								onChange={(ports) => change({ ports })}
							/>
						</>
					)}
				</Definition>
			)}
		/>
	);
}

const peerColumns: Column<Peer>[] = [
	{ key: "name", label: "Name", value: (p) => p.name },
	{
		key: "target",
		label: "Target",
		value: (p) =>
			p.target_integration ||
			[p.target_project, p.target_network].filter(Boolean).join("/") ||
			undefined,
	},
	{ key: "status", label: "Status", value: (p) => p.status || undefined },
];

export function Peers({ url }: { url: string }) {
	const [base, query] = url.split("?");
	return (
		<Collection<Peer>
			label="Peers"
			noun="Peer"
			url={url}
			columns={peerColumns}
			id={(row) => row.name}
			create={{
				fields: (
					<>
						<Field label="Name">
							<input name="name" required className="input" />
						</Field>
						<Choice
							label="Type"
							name="type"
							defaultValue="local"
							values={[
								{ value: "local", label: "Local network" },
								{ value: "remote", label: "Integration" },
							]}
						/>
						<Field label="Target project">
							<input name="target_project" className="input" />
						</Field>
						<Field label="Target network">
							<input name="target_network" className="input" />
						</Field>
						<Field label="Target integration">
							<input name="target_integration" className="input" />
						</Field>
						<Field label="Description">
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
