// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { request } from "@/monitoring/api";
import { createCertificate, pem } from "./certificate.ts";
import {
	fingerprint,
	HISTORY_NAME,
	OWNER as HISTORY_OWNER,
	isEnabled,
	LOGS_ADDRESS,
	PROJECT,
	pushFile,
	RETENTION_KEY,
	type Retention,
	retentionOf,
	run,
	type Server,
} from "./history-api.ts";
import {
	changePlacement,
	createContainer,
	type Placement,
	readPlacement,
} from "./placement-api.ts";
import type { EventType, LiveEvent } from "./stream.ts";

/** Also the name of the logger Incus sends its events to. */
export const LOGS_NAME = "incus-ui-logs";
const INSTANCE = `/1.0/instances/${LOGS_NAME}`;
const LOGGER = `logging.${LOGS_NAME}`;
const PORT = 3100;
/** Loki runs as this user in its image. */
const OWNER = "10001";
const SETUP_KEY = "user.incus-ui.setup";

/**
 * Loki asks nobody who they are, and every member must reach it over the
 * network. Only someone who knows the prefix, sent encrypted, gets an answer.
 */
const configuration = (
	prefix: string,
	retention: Retention,
) => `auth_enabled: false
server:
  http_listen_port: ${PORT}
  grpc_listen_address: 127.0.0.1
  http_path_prefix: /${prefix}
  http_tls_config:
    cert_file: /loki/server.crt
    key_file: /loki/server.key
  log_level: warn
common:
  instance_addr: 127.0.0.1
  path_prefix: /loki
  storage:
    filesystem:
      chunks_directory: /loki/chunks
      rules_directory: /loki/rules
  replication_factor: 1
  ring:
    kvstore:
      store: inmemory
schema_config:
  configs:
    - from: 2020-10-24
      store: tsdb
      object_store: filesystem
      schema: v13
      index:
        prefix: index_
        period: 24h
limits_config:
  retention_period: ${retention}
  # What this interface does to its own containers is of no use later.
  retention_stream:
    - selector: '{name=~"${HISTORY_NAME}|${LOGS_NAME}"}'
      priority: 1
      period: 24h
  max_query_length: 0
  split_queries_by_interval: 24h
compactor:
  working_directory: /loki/compactor
  retention_enabled: true
  delete_request_store: filesystem
analytics:
  reporting_enabled: false
`;

export interface LogsStatus {
	enabled: boolean;
	state?: string;
	memory?: number;
	retention?: Retention;
	placement?: Placement;
	/** Incus or this interface changed since the setup. */
	outdated?: boolean;
}

export const logsEnabled = (signal?: AbortSignal) =>
	isEnabled(signal, LOGS_NAME);

/** The address where every member finds the container, which follows its host. */
async function readHost(
	{ server_clustered, addresses }: Server["environment"],
	location: string,
	signal?: AbortSignal,
): Promise<string> {
	let url = `https://${addresses?.[0]}`;
	if (server_clustered)
		url = (
			await request<{ url: string }>(
				`/1.0/cluster/members/${encodeURIComponent(location)}`,
				{ signal },
			)
		).metadata.url;
	return new URL(url).hostname;
}

interface Container {
	location: string;
	config: Record<string, string>;
}

const readContainer = async (signal?: AbortSignal) =>
	(await request<Container>(`${INSTANCE}?${PROJECT}`, { signal })).metadata;

const readServer = async (signal?: AbortSignal) =>
	(
		await request<Server & { config?: Record<string, string> }>("/1.0", {
			signal,
		})
	).metadata;

/** Leaves the prefix out, which is new each time. */
const setupOf = (host: string, retention: Retention) =>
	fingerprint({ host, configuration: configuration("", retention) });

export async function readLogsStatus(
	signal?: AbortSignal,
): Promise<LogsStatus> {
	if (!(await logsEnabled(signal))) return { enabled: false };
	const [{ metadata }, container, server] = await Promise.all([
		request<{ status: string; memory?: { usage: number } }>(
			`${INSTANCE}/state?${PROJECT}`,
			{ signal },
		),
		readContainer(signal),
		readServer(signal),
	]);
	const host = await readHost(server.environment, container.location, signal);
	const retention = retentionOf(container.config);
	return {
		enabled: true,
		retention,
		placement: await readPlacement(LOGS_NAME, signal),
		state: metadata.status,
		memory: metadata.memory?.usage,
		outdated:
			!server.config?.[`${LOGGER}.target.address`] ||
			container.config[SETUP_KEY] !== (await setupOf(host, retention)),
	};
}

const setLogger = (values: Record<string, string>) =>
	run("/1.0", "PATCH", {
		config: Object.fromEntries(
			Object.entries(values).map(([key, value]) => [`${LOGGER}.${key}`, value]),
		),
	});

/** Settings of the logger, all emptied to remove it. */
const noLogger = {
	"target.type": "",
	"target.address": "",
	"target.ca_cert": "",
	types: "",
};

/** Gives Loki its settings with a new certificate and prefix, then tells Incus. */
export async function setUpLogs(kept?: Retention): Promise<void> {
	const [server, container] = await Promise.all([
		readServer(),
		readContainer(),
	]);
	const retention = kept ?? retentionOf(container.config);
	const host = await readHost(server.environment, container.location);
	const prefix = Array.from(
		crypto.getRandomValues(new Uint8Array(24)),
		(byte) => byte.toString(16).padStart(2, "0"),
	).join("");
	const { certificate, key } = await createCertificate(LOGS_NAME, host);
	const files = {
		"/loki/loki.yaml": configuration(prefix, retention),
		"/loki/server.crt": pem("CERTIFICATE", certificate),
		"/loki/server.key": key,
	};
	for (const [path, content] of Object.entries(files))
		await pushFile(INSTANCE, path, content, OWNER);
	await pushFile(
		`/1.0/instances/${HISTORY_NAME}`,
		LOGS_ADDRESS,
		`https://${host}:${PORT}/${prefix}`,
		HISTORY_OWNER,
	);
	await run(`${INSTANCE}?${PROJECT}`, "PATCH", {
		config: {
			"oci.entrypoint": "/usr/bin/loki -config.file=/loki/loki.yaml",
			[SETUP_KEY]: await setupOf(host, retention),
			[RETENTION_KEY]: retention,
		},
		devices: {
			loki: {
				type: "proxy",
				listen: `tcp:${host}:${PORT}`,
				connect: `tcp:127.0.0.1:${PORT}`,
			},
		},
	});
	const { metadata: state } = await request<{ status: string }>(
		`${INSTANCE}/state?${PROJECT}`,
	);
	await run(`${INSTANCE}/state?${PROJECT}`, "PUT", {
		action: state.status === "Running" ? "restart" : "start",
		timeout: 30,
	});
	await setLogger({
		"target.type": "loki",
		"target.address": `https://${host}:${PORT}/${prefix}`,
		"target.ca_cert": files["/loki/server.crt"],
		types: "lifecycle,logging",
	});
}

export async function enableLogs(
	step: (label: string) => void,
	placement: Placement,
	retention: Retention,
): Promise<void> {
	if (await logsEnabled()) throw new Error(translate("Logs are already kept."));
	try {
		step(translate("Downloading Loki"));
		await createContainer(
			LOGS_NAME,
			translate("Log history for the web interface"),
			"grafana/loki",
			placement,
		);
		step(translate("Configuring"));
		await setUpLogs(retention);
	} catch (error) {
		await disableLogs().catch(() => {});
		throw error;
	}
}

/** The address follows the member, so a move sets everything up again. */
export const placeLogs = (from: Placement, to: Placement) =>
	changePlacement(LOGS_NAME, from, to, () => setUpLogs());

export async function disableLogs(): Promise<void> {
	const { config } = await readServer();
	if (config?.[`${LOGGER}.target.type`]) await setLogger(noLogger);
	if (!(await logsEnabled())) return;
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

/** Reads the pairs Incus writes before a message, then what is left of it. */
export function parseLine(line: string) {
	const values: Record<string, string> = {};
	const pair = /([\w.-]+)="((?:[^"\\]|\\.)*)" /y;
	let rest = 0;
	for (let found = pair.exec(line); found; found = pair.exec(line)) {
		values[found[1] ?? ""] = (found[2] ?? "").replace(/\\(["\\])/g, "$1");
		rest = pair.lastIndex;
	}
	return { values, message: line.slice(rest) };
}

interface Answer {
	data: {
		result: { stream: Record<string, string>; values: [string, string][] }[];
	};
}

let count = 0;

function toEvents(type: EventType, { data }: Answer): LiveEvent[] {
	return data.result
		.flatMap(({ stream, values }) =>
			values.map(([nanoseconds, line]): LiveEvent => {
				const time = Number(nanoseconds.slice(0, -6));
				const { values: pairs, message } = parseLine(line);
				const context = Object.fromEntries(
					Object.entries(pairs).flatMap(([key, value]) =>
						key.startsWith("context-") ? [[key.slice(8), value]] : [],
					),
				);
				const username = pairs["requester-username"];
				return {
					// Below zero, apart from what this browser counts itself.
					id: --count,
					type,
					time,
					project: stream.project || context.project,
					message: pairs.action ?? message,
					level: pairs.level,
					source:
						type === "lifecycle"
							? pairs.source
							: Object.entries(context)
									.map(([key, value]) => `${key}=${value}`)
									.join(" "),
					requestor: username
						? {
								username,
								protocol: pairs["requester-protocol"] ?? "",
								address: pairs["requester-address"] ?? "",
							}
						: undefined,
					raw: {
						type,
						timestamp: new Date(time).toISOString(),
						location: stream.location,
						project: stream.project,
						metadata: { ...pairs, message },
					},
				};
			}),
		)
		.sort((a, b) => b.time - a.time);
}

/** How many entries one reading brings back at most. */
export const LOGS_PAGE = 200;

/** Reads what Loki kept before a time, through the container that can reach it. */
export async function readPastEvents(
	type: EventType,
	before: number,
	project: string | undefined,
	signal: AbortSignal,
): Promise<LiveEvent[]> {
	const retention = retentionOf((await readContainer(signal)).config);
	const start = before - Number.parseInt(retention, 10) * 86_400_000;
	// Logs carry no project label; an empty choice also takes what has none.
	const within = project ? `, project=~${JSON.stringify(`|${project}`)}` : "";
	const query = new URLSearchParams({
		query: `{app="incus", type="${type}"${within}} != "${HISTORY_NAME}" != "${LOGS_NAME}"`,
		start: `${start}000000`,
		end: `${before}000000`,
		limit: String(LOGS_PAGE),
		direction: "backward",
	});
	const { output, return: code } = (await run(
		`/1.0/instances/${HISTORY_NAME}/exec?${PROJECT}`,
		"POST",
		{
			command: [
				"/bin/sh",
				"-c",
				`wget -T 20 -qO- --no-check-certificate "$(cat ${LOGS_ADDRESS})/loki/api/v1/query_range?$1"`,
				"sh",
				String(query),
			],
			"record-output": true,
			"wait-for-websocket": false,
			interactive: false,
		},
	)) as { output?: Record<string, string>; return?: number };
	const [answer = "", problem = ""] = await Promise.all(
		["1", "2"].map(async (stream) => {
			const path = output?.[stream];
			if (!path) return "";
			const url = `${path}?${PROJECT}`;
			const response = await fetch(url, {
				credentials: "include",
				cache: "no-store",
			});
			const text = response.ok ? await response.text() : "";
			// Incus keeps recorded output until someone removes it.
			void fetch(url, { method: "DELETE", credentials: "include" }).catch(
				() => {},
			);
			return text;
		}),
	);
	if (code || !answer)
		throw new Error(
			// The address in it is a secret.
			problem.replace(/https?:\S+/g, "Loki").trim() ||
				translate("The kept logs did not answer."),
		);
	return toEvents(type, JSON.parse(answer) as Answer);
}
