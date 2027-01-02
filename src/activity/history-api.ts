// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { answerError, follow, request } from "@/monitoring/api";
import { createCertificate, pem } from "./certificate.ts";
import {
	changePlacement,
	createContainer,
	type Placement,
	readPlacement,
} from "./placement-api.ts";

/** Also the name of the metrics certificate. */
export const HISTORY_NAME = "incus-ui-history";
export const PROJECT = "project=default";
const INSTANCE = `/1.0/instances/${HISTORY_NAME}`;
const DATA = "/prometheus/ui";
/** Prometheus runs as this user in its image. */
export const OWNER = "65534";
/** Where the container finds the address of the kept logs and what opens them. */
export const LOGS_FILES = "/prometheus/logs-";
export const LOGS_ADDRESS = `${LOGS_FILES}address`;
export const LOGS_ACCESS = `${LOGS_FILES}access`;

export type HistoryRange = "5m" | "1h" | "24h" | "7d" | "30d";
/** Whole projects for the overview, or every instance on its own. */
export type HistorySubject = "projects" | "instances";

const SCRAPE_SECONDS = 15;
/** Ranges of hours, then of days, are written once every this many turns. */
const HOURS_EVERY = 4;
const DAYS_EVERY = 40;
const DAYS = {
	"7d": { span: 7 * 86_400, step: 3600, rate: "1h" },
	"30d": { span: 30 * 86_400, step: 10_800, rate: "3h" },
};
const ranges: Record<
	HistorySubject,
	Record<HistoryRange, { span: number; step: number; rate: string }>
> = {
	projects: {
		"5m": { span: 300, step: SCRAPE_SECONDS, rate: "1m" },
		"1h": { span: 3600, step: 60, rate: "2m" },
		"24h": { span: 86_400, step: 300, rate: "5m" },
		...DAYS,
	},
	instances: {
		"5m": { span: 300, step: SCRAPE_SECONDS, rate: "1m" },
		"1h": { span: 3600, step: 60, rate: "2m" },
		// One file holds every instance, so a day is stored more coarsely.
		"24h": { span: 86_400, step: 600, rate: "10m" },
		...DAYS,
	},
};

const queries = (subject: HistorySubject, rate: string) => {
	const by = subject === "projects" ? "project" : "project, name";
	const seconds = `sum by (${by}) (rate(incus_cpu_seconds_total{mode!~"idle|iowait|steal"}[${rate}]))`;
	const traffic = (direction: string) =>
		`round(sum by (${by}) (rate(incus_network_${direction}_bytes_total{device!="lo"}[${rate}])), 0.1)`;
	return {
		// An instance is measured against the processor time it may use.
		cpu:
			subject === "projects"
				? seconds
				: `round(100 * ${seconds} / max by (${by}) (incus_cpu_effective_total), 0.001)`,
		memory: `sum by (${by}) (incus_memory_MemTotal_bytes - incus_memory_MemAvailable_bytes)`,
		received: traffic("receive"),
		sent: traffic("transmit"),
	};
};

export type HistorySeries = keyof ReturnType<typeof queries>;
export type HistoryFile = Record<
	HistorySeries,
	{
		data: {
			result: {
				metric: { project?: string; name?: string };
				values: [number, string][];
			}[];
		};
	}
>;

const filePath = (subject: HistorySubject, range: HistoryRange) =>
	`${DATA}/${subject === "projects" ? "" : "instances-"}${range}.json`;

/** How long usage is kept, and the disk space that may take at most. */
const retentions = { "7d": "1GB", "30d": "4GB", "90d": "10GB" } as const;
export type Retention = keyof typeof retentions;
export const RETENTION_KEY = "user.incus-ui.retention";

export const retentionOf = (config: Record<string, string>): Retention => {
	const kept = config[RETENTION_KEY];
	return kept && kept in retentions ? (kept as Retention) : "7d";
};

/** Whether an event only tells that this interface read the container. */
export function isOwnReading({
	action,
	source,
	context,
}: Record<string, unknown>): boolean {
	const about = String(source ?? "");
	if (about !== INSTANCE && !about.startsWith(`${INSTANCE}/`)) return false;
	const { path, command } = (context ?? {}) as Record<string, unknown>;
	return action === "instance-file-retrieved"
		? String(path).startsWith(`${DATA}/`)
		: action === "instance-exec"
			? String(command).includes(LOGS_FILES)
			: action === "instance-log-retrieved" ||
				action === "instance-log-deleted";
}

/** Writes each range to a file, the only way a browser can read Prometheus. */
function script(retention: Retention): string {
	const write = (range: HistoryRange) =>
		(["projects", "instances"] as const)
			.map((subject) => {
				const { span, step, rate } = ranges[subject][range];
				const parts = Object.entries(queries(subject, rate)).map(
					([key, query], index) =>
						`printf '${index ? "," : "{"}"${key}":' && wget -qO- "$api?query=${encodeURIComponent(query)}&start=$((now-${span}))&end=$now&step=${step}"`,
				);
				const path = filePath(subject, range);
				return `  { ${parts.join(" &&\n    ")} && printf '}'; } > ${path}.tmp && mv ${path}.tmp ${path}`;
			})
			.join("\n");
	return `#!/bin/sh
/bin/prometheus --config.file=/prometheus/prometheus.yml --storage.tsdb.path=/prometheus/data \\
  --storage.tsdb.retention.time=${retention} --storage.tsdb.retention.size=${retentions[retention]} \\
  --web.listen-address=127.0.0.1:9090 &
prometheus=$!
trap 'kill $prometheus; wait $prometheus; exit' TERM INT PWR
mkdir -p ${DATA}
api=http://127.0.0.1:9090/api/v1/query_range
turn=0
while kill -0 $prometheus; do
  sleep ${SCRAPE_SECONDS} & wait $!
  now=$(date +%s)
${write("5m")}
  if [ $((turn % ${HOURS_EVERY})) -eq 0 ]; then
${write("1h")}
${write("24h")}
  fi
  if [ $((turn % ${DAYS_EVERY})) -eq 0 ]; then
${write("7d")}
${write("30d")}
  fi
  turn=$((turn + 1))
done
`;
}

export interface Server {
	environment: {
		addresses?: string[] | null;
		certificate: string;
		server_name: string;
		server_clustered: boolean;
	};
	api_extensions: string[];
}

export interface HistoryStatus {
	enabled: boolean;
	state?: string;
	memory?: number;
	/** Time of the newest stored measurement. */
	sampled?: number;
	/** Incus or this interface changed since the setup, so data is missing. */
	outdated?: boolean;
	retention?: Retention;
	placement?: Placement;
	/** Why it cannot be enabled here. */
	blocked?: string;
}

/** Each member only measures its own instances, so Prometheus asks all of them. */
async function readTargets(
	{ server_clustered, addresses }: Server["environment"],
	signal?: AbortSignal,
): Promise<string[]> {
	if (!server_clustered) return addresses?.slice(0, 1) ?? [];
	const { metadata } = await request<{ url: string }[] | null>(
		"/1.0/cluster/members?recursion=1",
		{ signal },
	);
	return (metadata ?? []).map(({ url }) => new URL(url).host).sort();
}

/** The files that tell Prometheus what to read, how to trust it and what to write. */
async function setup(
	environment: Server["environment"],
	retention: Retention,
	signal?: AbortSignal,
): Promise<Record<string, string>> {
	// Members share one certificate but each answers with its own name, so
	// a cluster is checked against the local address that certificate also covers.
	const name = environment.server_clustered
		? "127.0.0.1"
		: environment.server_name;
	return {
		"/prometheus/run.sh": script(retention),
		"/prometheus/server.crt": environment.certificate,
		"/prometheus/prometheus.yml": `global:
  scrape_interval: 15s
scrape_configs:
  - job_name: incus
    scheme: https
    metrics_path: /1.0/metrics
    static_configs:
      - targets: ${JSON.stringify(await readTargets(environment, signal))}
    tls_config:
      ca_file: /prometheus/server.crt
      cert_file: /prometheus/metrics.crt
      key_file: /prometheus/metrics.key
      server_name: ${JSON.stringify(name)}
`,
	};
}

const fileUrl = (path: string, instance = INSTANCE) =>
	`${instance}/files?${PROJECT}&path=${encodeURIComponent(path)}`;

/** The setting of the container that says which setup it received. */
const SETUP_KEY = "user.incus-ui.setup";

export async function fingerprint(
	files: Record<string, unknown>,
): Promise<string> {
	const bytes = new TextEncoder().encode(JSON.stringify(files));
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
}

/** How long usage is kept, or nothing when history is off. */
export async function readRetention(
	signal?: AbortSignal,
): Promise<Retention | undefined> {
	return (await isEnabled(signal))
		? retentionOf(await readConfig(signal))
		: undefined;
}

const readConfig = async (signal?: AbortSignal) =>
	(
		await request<{ config: Record<string, string> }>(
			`${INSTANCE}?${PROJECT}`,
			{ signal },
		)
	).metadata.config;

/** Whether the container received another setup than the one this server needs. */
async function isOutdated(
	config: Record<string, string>,
	signal?: AbortSignal,
): Promise<boolean> {
	try {
		const { metadata } = await request<Server>("/1.0", { signal });
		const files = await setup(
			metadata.environment,
			retentionOf(config),
			signal,
		);
		return config[SETUP_KEY] !== (await fingerprint(files));
	} catch {
		// Someone who may not read the server cannot repair it either.
		return false;
	}
}

/** Writes the setup, then notes it on the container. */
async function configure(
	environment: Server["environment"],
	retention: Retention,
) {
	const files = await setup(environment, retention);
	for (const [path, content] of Object.entries(files))
		await push(path, content);
	await run(`${INSTANCE}?${PROJECT}`, "PATCH", {
		config: {
			"oci.entrypoint": "/bin/sh /prometheus/run.sh",
			[SETUP_KEY]: await fingerprint(files),
			[RETENTION_KEY]: retention,
		},
	});
}

export async function isEnabled(
	signal?: AbortSignal,
	name = HISTORY_NAME,
): Promise<boolean> {
	const { metadata } = await request<string[] | null>(
		`/1.0/instances?${PROJECT}`,
		{ signal },
	);
	return !!metadata?.some(
		(path) => path.split("?")[0] === `/1.0/instances/${name}`,
	);
}

export async function readHistoryStatus(
	signal?: AbortSignal,
): Promise<HistoryStatus> {
	if (await isEnabled(signal)) {
		const { metadata } = await request<{
			status: string;
			memory?: { usage: number };
		}>(`${INSTANCE}/state?${PROJECT}`, { signal });
		const file =
			metadata.status === "Running"
				? await readHistoryFile(
						"projects",
						"1h",
						signal ?? new AbortController().signal,
					)
				: undefined;
		const config = await readConfig(signal);
		const sample = file?.memory.data.result[0]?.values.at(-1)?.[0];
		return {
			enabled: true,
			sampled: sample && sample * 1000,
			state: metadata.status,
			memory: metadata.memory?.usage,
			outdated: await isOutdated(config, signal),
			retention: retentionOf(config),
			placement: await readPlacement(HISTORY_NAME, signal),
		};
	}
	const { metadata } = await request<Server>("/1.0", { signal });
	const blocked = !metadata.api_extensions.includes("instance_oci")
		? translate("This Incus cannot run OCI containers")
		: !metadata.environment.server_clustered &&
				!metadata.environment.addresses?.length
			? translate("Incus does not listen on the network")
			: undefined;
	return { enabled: false, blocked };
}

export async function readMetrics(): Promise<string> {
	const response = await fetch("/1.0/metrics", {
		credentials: "include",
		cache: "no-store",
	});
	if (response.status === 403)
		throw new Error(translate("This session cannot read the metrics."));
	if (!response.ok) {
		const body = await response.json().catch(() => undefined);
		throw answerError(response.status, body?.error);
	}
	return response.text();
}

export async function readHistoryFile(
	subject: HistorySubject,
	range: HistoryRange,
	signal: AbortSignal,
): Promise<HistoryFile | undefined> {
	const response = await fetch(fileUrl(filePath(subject, range)), {
		credentials: "include",
		cache: "no-store",
		signal,
	});
	return response.ok ? response.json() : undefined;
}

/** Sends a change, follows its operation to the end and returns what it left. */
export async function run(
	path: string,
	method: string,
	body?: unknown,
): Promise<Record<string, unknown>> {
	const { operation } = await request<unknown>(path, {
		method,
		headers: { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	if (!operation) return {};
	const [url, query = PROJECT] = operation.split("?");
	return (await follow(`${url}?${query}`)).metadata ?? {};
}

export async function pushFile(
	instance: string,
	path: string,
	content: string,
	owner: string,
) {
	await request(fileUrl(path, instance), {
		method: "POST",
		headers: {
			"Content-Type": "application/octet-stream",
			"X-Incus-type": "file",
			"X-Incus-uid": owner,
			"X-Incus-gid": owner,
			"X-Incus-mode": path.endsWith(".sh") ? "0700" : "0600",
		},
		body: content,
	});
}

/** What a file of a container holds, or nothing when it has no such file. */
export async function readFile(
	instance: string,
	path: string,
): Promise<string | undefined> {
	const response = await fetch(fileUrl(path, instance), {
		credentials: "include",
		cache: "no-store",
	});
	if (response.status === 404) return;
	if (!response.ok) {
		const body = await response.json().catch(() => undefined);
		throw answerError(response.status, body?.error);
	}
	return response.text();
}

const push = (path: string, content: string) =>
	pushFile(INSTANCE, path, content, OWNER);

export async function enableHistory(
	step: (label: string) => void,
	placement: Placement,
	retention: Retention,
): Promise<void> {
	const { metadata } = await request<Server>("/1.0");
	if (await isEnabled())
		throw new Error(translate("History is already enabled."));
	try {
		step(translate("Creating certificate"));
		await removeCertificate();
		const client = await createCertificate(HISTORY_NAME);
		await run("/1.0/certificates", "POST", {
			type: "metrics",
			name: HISTORY_NAME,
			certificate: client.certificate,
		});
		step(translate("Downloading Prometheus"));
		await createContainer(
			HISTORY_NAME,
			translate("Usage history for the web interface"),
			"prom/prometheus",
			placement,
		);
		step(translate("Configuring"));
		await push(
			"/prometheus/metrics.crt",
			pem("CERTIFICATE", client.certificate),
		);
		await push("/prometheus/metrics.key", client.key);
		await configure(metadata.environment, retention);
		step(translate("Starting"));
		await run(`${INSTANCE}/state?${PROJECT}`, "PUT", { action: "start" });
	} catch (error) {
		// Leave nothing half built; the first error is the one worth showing.
		await disableHistory().catch(() => {});
		throw error;
	}
}

async function removeCertificate() {
	const { metadata } = await request<
		{ fingerprint: string; name: string; type: string }[] | null
	>("/1.0/certificates?recursion=1");
	for (const item of metadata ?? [])
		if (item.name === HISTORY_NAME && item.type === "metrics")
			await run(`/1.0/certificates/${item.fingerprint}`, "DELETE");
}

/** Brings the setup up to date, or to another retention, keeping what is stored. */
export async function repairHistory(retention?: Retention): Promise<void> {
	const { metadata } = await request<Server>("/1.0");
	await configure(
		metadata.environment,
		retention ?? retentionOf(await readConfig()),
	);
	const { metadata: state } = await request<{ status: string }>(
		`${INSTANCE}/state?${PROJECT}`,
	);
	await run(`${INSTANCE}/state?${PROJECT}`, "PUT", {
		action: state.status === "Running" ? "restart" : "start",
		timeout: 30,
	});
}

/** Changes where it runs or the memory it may use, keeping what is stored. */
export const placeHistory = (from: Placement, to: Placement) =>
	changePlacement(HISTORY_NAME, from, to, startHistory);

export async function startHistory(): Promise<void> {
	await run(`${INSTANCE}/state?${PROJECT}`, "PUT", { action: "start" });
}

export async function disableHistory(): Promise<void> {
	if (await isEnabled()) {
		const { metadata } = await request<{ status: string }>(
			`${INSTANCE}/state?${PROJECT}`,
		);
		if (metadata.status !== "Stopped")
			await run(`${INSTANCE}/state?${PROJECT}`, "PUT", {
				action: "stop",
				force: true,
			});
		await run(`${INSTANCE}?${PROJECT}`, "DELETE");
	}
	await removeCertificate();
}
