// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { request } from "@/monitoring/api";
import { createCertificate, pem } from "./certificate.ts";

/** Also the name of the metrics certificate. */
export const HISTORY_NAME = "incus-ui-history";
const PROJECT = "project=default";
const INSTANCE = `/1.0/instances/${HISTORY_NAME}`;
const DATA = "/prometheus/ui";
/** Prometheus runs as this user in its image. */
const OWNER = "65534";

export type HistoryRange = "1h" | "24h";
const ranges: Record<
	HistoryRange,
	{ span: number; step: number; rate: string }
> = {
	"1h": { span: 3600, step: 60, rate: "2m" },
	"24h": { span: 86_400, step: 300, rate: "5m" },
};

const queries = (rate: string) => ({
	cpu: `sum by (project) (rate(incus_cpu_seconds_total{mode!~"idle|iowait|steal"}[${rate}]))`,
	memory:
		"sum by (project) (incus_memory_MemTotal_bytes - incus_memory_MemAvailable_bytes)",
	received: `sum by (project) (rate(incus_network_receive_bytes_total{device!="lo"}[${rate}]))`,
	sent: `sum by (project) (rate(incus_network_transmit_bytes_total{device!="lo"}[${rate}]))`,
});

export type HistorySeries = keyof ReturnType<typeof queries>;
export type HistoryFile = Record<
	HistorySeries,
	{
		data: {
			result: {
				metric: { project?: string };
				values: [number, string][];
			}[];
		};
	}
>;

/** Writes each range to a file, the only way a browser can read Prometheus. */
function script(): string {
	const write = Object.entries(ranges).map(([name, { span, step, rate }]) => {
		const parts = Object.entries(queries(rate)).map(
			([key, query], index) =>
				`printf '${index ? "," : "{"}"${key}":' && wget -qO- "$api?query=${encodeURIComponent(query)}&start=$((now-${span}))&end=$now&step=${step}"`,
		);
		return `  { ${parts.join(" &&\n    ")} && printf '}'; } > ${DATA}/${name}.tmp && mv ${DATA}/${name}.tmp ${DATA}/${name}.json`;
	});
	return `#!/bin/sh
/bin/prometheus --config.file=/prometheus/prometheus.yml --storage.tsdb.path=/prometheus/data \\
  --storage.tsdb.retention.time=7d --storage.tsdb.retention.size=1GB \\
  --web.listen-address=127.0.0.1:9090 &
prometheus=$!
trap 'kill $prometheus; wait $prometheus; exit' TERM INT PWR
mkdir -p ${DATA}
api=http://127.0.0.1:9090/api/v1/query_range
while kill -0 $prometheus; do
  sleep 30 & wait $!
  now=$(date +%s)
${write.join("\n")}
done
`;
}

interface Server {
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
	/** The certificate or members of Incus changed since the setup, so data is missing. */
	outdated?: boolean;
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

/** The files that tell Prometheus which servers to read and how to trust them. */
async function connection(
	environment: Server["environment"],
	signal?: AbortSignal,
): Promise<Record<string, string>> {
	// Members share one certificate but each answers with its own name, so
	// a cluster is checked against the local address that certificate also covers.
	const name = environment.server_clustered
		? "127.0.0.1"
		: environment.server_name;
	return {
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

const fileUrl = (path: string) =>
	`${INSTANCE}/files?${PROJECT}&path=${encodeURIComponent(path)}`;

/** Whether the stored connection still matches the server; unreadable files say nothing. */
async function isOutdated(signal?: AbortSignal): Promise<boolean> {
	try {
		const { metadata } = await request<Server>("/1.0", { signal });
		const expected = await connection(metadata.environment, signal);
		const stored = await Promise.all(
			Object.keys(expected).map(async (path) => {
				const response = await fetch(fileUrl(path), {
					credentials: "include",
					cache: "no-store",
					signal,
				});
				return response.ok ? response.text() : undefined;
			}),
		);
		return Object.values(expected).some((content, index) => {
			const found = stored[index];
			return found !== undefined && found.trim() !== content.trim();
		});
	} catch {
		return false;
	}
}

export async function isEnabled(signal?: AbortSignal): Promise<boolean> {
	const { metadata } = await request<string[] | null>(
		`/1.0/instances?${PROJECT}`,
		{ signal },
	);
	return !!metadata?.some((path) => path.split("?")[0] === INSTANCE);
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
				? await readHistoryFile("1h", signal ?? new AbortController().signal)
				: undefined;
		const sample = file?.memory.data.result[0]?.values.at(-1)?.[0];
		return {
			enabled: true,
			sampled: sample && sample * 1000,
			state: metadata.status,
			memory: metadata.memory?.usage,
			outdated: await isOutdated(signal),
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

export class MetricsForbidden extends Error {
	constructor() {
		super(
			translate(
				"Incus only answers /1.0/metrics for certificates of type metrics.",
			),
		);
	}
}

export async function readMetrics(): Promise<string> {
	const response = await fetch("/1.0/metrics", {
		credentials: "include",
		cache: "no-store",
	});
	if (response.status === 403) throw new MetricsForbidden();
	if (!response.ok) {
		const body = await response.json().catch(() => undefined);
		throw new Error(
			body?.error ||
				translate("Incus answered {status}.", { status: response.status }),
		);
	}
	return response.text();
}

export async function readHistoryFile(
	range: HistoryRange,
	signal: AbortSignal,
): Promise<HistoryFile | undefined> {
	const response = await fetch(fileUrl(`${DATA}/${range}.json`), {
		credentials: "include",
		cache: "no-store",
		signal,
	});
	return response.ok ? response.json() : undefined;
}

/** Sends a change and follows its operation to the end. */
async function run(path: string, method: string, body?: unknown) {
	const { operation } = await request<unknown>(path, {
		method,
		headers: { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	if (!operation) return;
	const [url, query = PROJECT] = operation.split("?");
	for (;;) {
		const { metadata } = await request<{ status_code: number; err?: string }>(
			`${url}/wait?timeout=30&${query}`,
		);
		if (metadata.status_code < 200) continue;
		if (metadata.status_code !== 200)
			throw new Error(
				metadata.err || translate("The operation did not finish."),
			);
		return;
	}
}

async function push(path: string, content: string, mode = "0600") {
	await request(fileUrl(path), {
		method: "POST",
		headers: {
			"Content-Type": "application/octet-stream",
			"X-Incus-type": "file",
			"X-Incus-uid": OWNER,
			"X-Incus-gid": OWNER,
			"X-Incus-mode": mode,
		},
		body: content,
	});
}

export async function enableHistory(
	step: (label: string) => void,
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
		await run(`/1.0/instances?${PROJECT}`, "POST", {
			name: HISTORY_NAME,
			type: "container",
			description: translate("Usage history for the web interface"),
			config: { "limits.memory": "512MiB", "boot.autostart": "true" },
			source: {
				type: "image",
				mode: "pull",
				protocol: "oci",
				server: "https://docker.io",
				alias: "prom/prometheus",
			},
		});
		step(translate("Configuring"));
		for (const [path, content] of Object.entries(
			await connection(metadata.environment),
		))
			await push(path, content);
		await push(
			"/prometheus/metrics.crt",
			pem("CERTIFICATE", client.certificate),
		);
		await push("/prometheus/metrics.key", client.key);
		await push("/prometheus/run.sh", script(), "0700");
		await run(`${INSTANCE}?${PROJECT}`, "PATCH", {
			config: { "oci.entrypoint": "/bin/sh /prometheus/run.sh" },
		});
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

/** Follows a server whose certificate or members changed, keeping what is stored. */
export async function repairHistory(): Promise<void> {
	const { metadata } = await request<Server>("/1.0");
	for (const [path, content] of Object.entries(
		await connection(metadata.environment),
	))
		await push(path, content);
	const { metadata: state } = await request<{ status: string }>(
		`${INSTANCE}/state?${PROJECT}`,
	);
	if (state.status !== "Running") return startHistory();
	// Prometheus reads its files again on this signal, without stopping.
	await run(`${INSTANCE}/exec?${PROJECT}`, "POST", {
		command: ["/bin/sh", "-c", "kill -HUP $(pidof prometheus)"],
		interactive: false,
		"wait-for-websocket": false,
	});
}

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
