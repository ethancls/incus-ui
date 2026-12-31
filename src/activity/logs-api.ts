// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { request } from "@/monitoring/api";
import type { Operation } from "./api.ts";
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
export const LOGGER = `logging.${LOGS_NAME}`;
const PORT = 3100;
/** Loki runs as this user in its image. */
const OWNER = "10001";
const SETUP_KEY = "user.incus-ui.setup";

/** Keeps the operations Incus never sends to a logger. */
export const OPS_NAME = "incus-ui-ops";
const OPS_INSTANCE = `/1.0/instances/${OPS_NAME}`;
const OPS_IMAGE = "python:3-alpine";
const OPS_ENTRY = "/usr/local/bin/python3 /root/collect.py";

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
    - selector: '{name=~"${HISTORY_NAME}|${LOGS_NAME}|${OPS_NAME}"}'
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

/**
 * Incus finishes an operation and forgets it five seconds later, and no
 * logger receives it. This walks the list twice a second, in every project
 * it may read, and copies each finished operation into Loki.
 */
const collector = `import json
import os
import ssl
import time
import urllib.parse
import urllib.request
from datetime import datetime

DIR = "/root"
OURS = ("${HISTORY_NAME}", "${LOGS_NAME}", "${OPS_NAME}")
STATE = "/root/sent.json"


def read(name):
    with open(os.path.join(DIR, name)) as file:
        return file.read().strip()


API = read("incus-address")
LOKI = read("loki-address")
PROJECTS = [line for line in read("projects").splitlines() if line]

api_tls = ssl.create_default_context(cafile=os.path.join(DIR, "incus-ca.pem"))
api_tls.check_hostname = False
api_tls.load_cert_chain(
    os.path.join(DIR, "client.crt"), os.path.join(DIR, "client.key")
)
loki_tls = ssl.create_default_context(cafile=os.path.join(DIR, "loki.crt"))
loki_tls.check_hostname = False
api = urllib.request.build_opener(
    urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=api_tls)
)
loki = urllib.request.build_opener(
    urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=loki_tls)
)


def since(iso):
    try:
        text = iso.replace("Z", "+00:00")
        if "." in text:
            head, tail = text.split(".", 1)
            digits = ""
            for char in tail:
                if not char.isdigit():
                    break
                digits += char
            text = head + "." + digits[:6].ljust(6, "0") + tail[len(digits):]
        moment = datetime.fromisoformat(text)
        return int(moment.timestamp()) * 1000000000 + moment.microsecond * 1000
    except Exception:
        return time.time_ns()


def own(operation):
    paths = [
        path
        for group in (operation.get("resources") or {}).values()
        for path in group or []
    ]
    return bool(paths) and all(
        any(path.startswith("/1.0/instances/" + name) for name in OURS)
        for path in paths
    )


def push(stream, moment, line):
    body = json.dumps(
        {"streams": [{"stream": stream, "values": [[str(moment), line]]}]}
    ).encode()
    written = urllib.request.Request(
        LOKI + "/loki/api/v1/push",
        data=body,
        headers={"Content-Type": "application/json"},
    )
    with loki.open(written, timeout=10) as answer:
        answer.read()


def load():
    try:
        with open(STATE) as file:
            return json.load(file)
    except Exception:
        return {}


sent = load()
told = ""
told_at = 0.0


def trouble(problem):
    global told, told_at
    now = time.time()
    if str(problem) != told or now - told_at > 60:
        print("operations collector:", problem, flush=True)
        told = str(problem)
        told_at = now


while True:
    for project in PROJECTS:
        url = (
            API
            + "/1.0/operations?project="
            + urllib.parse.quote(project)
            + "&recursion=1"
        )
        try:
            with api.open(url, timeout=10) as answer:
                groups = json.load(answer).get("metadata") or {}
        except Exception as problem:
            trouble(problem)
            continue

        for operations in groups.values():
            for operation in operations or []:
                if operation.get("status_code", 0) < 200:
                    continue

                identifier = operation.get("id")
                if not identifier or identifier in sent or own(operation):
                    continue

                operation["project"] = project
                moment = since(operation.get("updated_at") or "")
                stream = {
                    "app": "incus",
                    "type": "operation",
                    "location": operation.get("location") or "",
                    "project": project,
                }
                try:
                    push(
                        stream,
                        moment,
                        json.dumps(operation, separators=(",", ":")),
                    )
                    sent[identifier] = moment
                except Exception as problem:
                    trouble(problem)

    if len(sent) > 600:
        sent = dict(sorted(sent.items(), key=lambda item: item[1])[-300:])
    try:
        with open(STATE + ".new", "w") as file:
            json.dump(sent, file)
        os.replace(STATE + ".new", STATE)
    except Exception as problem:
        trouble(problem)
    time.sleep(2)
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

/** The address at which a member answers the Incus API. */
async function readMemberUrl(
	{ server_clustered, addresses }: Server["environment"],
	location: string,
	signal?: AbortSignal,
): Promise<string> {
	if (server_clustered)
		return (
			await request<{ url: string }>(
				`/1.0/cluster/members/${encodeURIComponent(location)}`,
				{ signal },
			)
		).metadata.url;
	return `https://${addresses?.[0]}`;
}

/** The address where every member finds the container, which follows its host. */
async function readHost(
	environment: Server["environment"],
	location: string,
	signal?: AbortSignal,
): Promise<string> {
	return new URL(await readMemberUrl(environment, location, signal)).hostname;
}

interface Container {
	location: string;
	config: Record<string, string>;
	expanded_devices?: Record<string, Record<string, string>> | null;
}

const readContainer = async (signal?: AbortSignal) =>
	(await request<Container>(`${INSTANCE}?${PROJECT}`, { signal })).metadata;

const readServer = async (signal?: AbortSignal) =>
	(
		await request<Server & { config?: Record<string, string> }>("/1.0", {
			signal,
		})
	).metadata;

async function readProjects(signal?: AbortSignal): Promise<string[]> {
	const { metadata } = await request<{ name: string }[] | null>(
		"/1.0/projects?recursion=1",
		{ signal },
	);
	return (metadata ?? []).map(({ name }) => name).sort();
}

/** Leaves the prefix out, which is new each time. */
const setupOf = (host: string, retention: Retention, projects: string[]) =>
	fingerprint({
		host,
		configuration: configuration("", retention),
		projects,
		collector,
	});

export async function readLogsStatus(
	signal?: AbortSignal,
): Promise<LogsStatus> {
	if (!(await logsEnabled(signal))) return { enabled: false };
	const [{ metadata }, container, server, projects, ops] = await Promise.all([
		request<{ status: string; memory?: { usage: number } }>(
			`${INSTANCE}/state?${PROJECT}`,
			{ signal },
		),
		readContainer(signal),
		readServer(signal),
		readProjects(signal),
		isEnabled(signal, OPS_NAME),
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
			!ops ||
			!server.config?.[`${LOGGER}.target.address`] ||
			container.config[SETUP_KEY] !==
				(await setupOf(host, retention, projects)),
	};
}

/** Changes the logger settings; every member then reads them again. */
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

async function removeOpsCertificate() {
	const { metadata } = await request<
		{ fingerprint: string; name: string; type: string }[] | null
	>("/1.0/certificates?recursion=1");
	for (const item of metadata ?? [])
		if (item.name === OPS_NAME && item.type === "client")
			await run(`/1.0/certificates/${item.fingerprint}`, "DELETE");
}

async function removeOpsContainer() {
	if (!(await isEnabled(undefined, OPS_NAME))) return;
	const { metadata } = await request<{ status: string }>(
		`${OPS_INSTANCE}/state?${PROJECT}`,
	);
	if (metadata.status !== "Stopped")
		await run(`${OPS_INSTANCE}/state?${PROJECT}`, "PUT", {
			action: "stop",
			force: true,
		});
	await run(`${OPS_INSTANCE}?${PROJECT}`, "DELETE");
}

async function readOpsPlacement(): Promise<Pick<Placement, "member" | "pool">> {
	const { metadata } = await request<{
		location: string;
		expanded_devices?: Record<string, Record<string, string>> | null;
	}>(`${OPS_INSTANCE}?${PROJECT}`);
	const root = Object.values(metadata.expanded_devices ?? {}).find(
		({ type, path }) => type === "disk" && path === "/",
	);
	return { member: metadata.location, pool: root?.pool };
}

/**
 * Sets up the collector that copies operations into Loki, beside the logs
 * container so that it reaches both Incus and Loki. Incus gives a certificate
 * access to the projects only, as the one it sends logs with gives nothing else.
 */
async function setUpOps(
	server: Server,
	logs: Container,
	api: string,
	address: string,
	loki: string,
): Promise<void> {
	const projects = await readProjects();
	const root = Object.values(logs.expanded_devices ?? {}).find(
		({ type, path }) => type === "disk" && path === "/",
	);
	const placement: Placement = {
		member: logs.location,
		pool: root?.pool,
		memory: "256MiB",
	};
	await removeOpsCertificate();
	const client = await createCertificate(OPS_NAME);
	await run("/1.0/certificates", "POST", {
		type: "client",
		name: OPS_NAME,
		certificate: client.certificate,
		restricted: true,
		projects,
	});
	const here = (await isEnabled(undefined, OPS_NAME))
		? await readOpsPlacement()
		: undefined;
	if (here?.member !== placement.member || here?.pool !== placement.pool) {
		await removeOpsContainer();
		await createContainer(
			OPS_NAME,
			translate("Operations history for the web interface"),
			OPS_IMAGE,
			placement,
		);
	}
	const files: Record<string, string> = {
		"/root/collect.py": collector,
		"/root/projects": projects.join("\n"),
		"/root/incus-address": api,
		"/root/incus-ca.pem": server.environment.certificate,
		"/root/client.crt": pem("CERTIFICATE", client.certificate),
		"/root/client.key": client.key,
		"/root/loki-address": address,
		"/root/loki.crt": loki,
	};
	for (const [path, content] of Object.entries(files))
		await pushFile(`${OPS_INSTANCE}`, path, content, "0");
	await run(`${OPS_INSTANCE}?${PROJECT}`, "PATCH", {
		config: { "oci.entrypoint": OPS_ENTRY },
	});
	const { metadata: state } = await request<{ status: string }>(
		`${OPS_INSTANCE}/state?${PROJECT}`,
	);
	await run(`${OPS_INSTANCE}/state?${PROJECT}`, "PUT", {
		action: state.status === "Running" ? "restart" : "start",
		timeout: 30,
	});
}

/** Waits until Loki answers again, a restart takes some seconds. */
async function waitLoki(): Promise<void> {
	for (let attempt = 0; attempt < 25; attempt++) {
		const { output, return: code } = (await run(
			`/1.0/instances/${HISTORY_NAME}/exec?${PROJECT}`,
			"POST",
			{
				command: [
					"/bin/sh",
					"-c",
					`wget -T 4 -qO- --no-check-certificate "$(cat ${LOGS_ADDRESS})/loki/api/v1/labels"`,
				],
				"record-output": true,
				"wait-for-websocket": false,
				interactive: false,
			},
		)) as { output?: Record<string, string>; return?: number };
		const path = output?.["1"];
		let answer = "";
		if (path) {
			const url = `${path}?${PROJECT}`;
			const response = await fetch(url, {
				credentials: "include",
				cache: "no-store",
			});
			answer = response.ok ? await response.text() : "";
			void fetch(url, { method: "DELETE", credentials: "include" }).catch(
				() => {},
			);
		}
		if (!code && answer.includes('"status":"success"')) return;
		await new Promise((resolve) => setTimeout(resolve, 2000));
	}
	throw new Error(translate("Loki did not start."));
}

const LOGGER_ADDRESS = `${LOGGER}.target.address`;
const LOGGER_CERT = `${LOGGER}.target.ca_cert`;

/**
 * Gives Loki its settings, with a new certificate and prefix when Incus does
 * not already send to this member, then tells Incus. Members read a changed
 * logger only once, while they may still be busy with their old one, so the
 * address stays the same whenever it can.
 */
export async function setUpLogs(kept?: Retention): Promise<void> {
	const [server, container, projects] = await Promise.all([
		readServer(),
		readContainer(),
		readProjects(),
	]);
	const retention = kept ?? retentionOf(container.config);
	const api = await readMemberUrl(server.environment, container.location);
	const host = new URL(api).hostname;
	const base = `https://${host}:${PORT}/`;
	const current = server.config?.[LOGGER_ADDRESS] ?? "";
	const known = server.config?.[LOGGER_CERT] ?? "";
	const keptAddress =
		current.startsWith(base) &&
		current.length > base.length &&
		known !== "" &&
		server.config?.[`${LOGGER}.target.type`] === "loki" &&
		server.config?.[`${LOGGER}.types`] === "lifecycle,logging";
	let prefix: string;
	let certificate: string;
	if (keptAddress) {
		prefix = current.slice(base.length);
		certificate = known;
	} else {
		prefix = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
			byte.toString(16).padStart(2, "0"),
		).join("");
		const client = await createCertificate(LOGS_NAME, host);
		certificate = pem("CERTIFICATE", client.certificate);
		await pushFile(INSTANCE, "/loki/server.crt", certificate, OWNER);
		await pushFile(INSTANCE, "/loki/server.key", client.key, OWNER);
	}
	await pushFile(
		INSTANCE,
		"/loki/loki.yaml",
		configuration(prefix, retention),
		OWNER,
	);
	const address = `${base}${prefix}`;
	await pushFile(
		`/1.0/instances/${HISTORY_NAME}`,
		LOGS_ADDRESS,
		address,
		HISTORY_OWNER,
	);
	await run(`${INSTANCE}?${PROJECT}`, "PATCH", {
		config: {
			"oci.entrypoint": "/usr/bin/loki -config.file=/loki/loki.yaml",
			[SETUP_KEY]: await setupOf(host, retention, projects),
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
	if (!keptAddress) {
		await waitLoki();
		await setLogger({
			"target.type": "loki",
			"target.address": address,
			"target.ca_cert": certificate,
			types: "lifecycle,logging",
		});
	}
	await setUpOps(server, container, api, address, certificate);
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
	await removeOpsContainer();
	await removeOpsCertificate();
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

/**
 * Reads Loki through the history container, which is the only one with a
 * shell and wget. The address stays inside it, never in the browser.
 */
async function queryLoki(
	query: string,
	before: number,
	signal: AbortSignal,
): Promise<Answer> {
	const retention = retentionOf((await readContainer(signal)).config);
	const start = before - Number.parseInt(retention, 10) * 86_400_000;
	const parameters = new URLSearchParams({
		query,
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
				String(parameters),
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
	return JSON.parse(answer) as Answer;
}

/** Incus's own containers say nothing about the people using them. */
const NOT_OURS = `!= "${HISTORY_NAME}" != "${LOGS_NAME}" != "${OPS_NAME}"`;

/** Reads what Loki kept before a time, through the container that can reach it. */
export async function readPastEvents(
	type: EventType,
	before: number,
	project: string | undefined,
	signal: AbortSignal,
): Promise<LiveEvent[]> {
	// Logs carry no project label; an empty choice also takes what has none.
	const within = project ? `, project=~${JSON.stringify(`|${project}`)}` : "";
	return toEvents(
		type,
		await queryLoki(
			`{app="incus", type="${type}"${within}} ${NOT_OURS}`,
			before,
			signal,
		),
	);
}

/** Reads the operations the collector copied into Loki, newest first. */
async function readKeptOperations(
	query: string,
	before: number,
	signal: AbortSignal,
): Promise<Operation[]> {
	const answer = await queryLoki(query, before, signal);
	const known = new Set<string>();
	return answer.data.result
		.flatMap(({ stream, values }) =>
			values.flatMap(([, line]): Operation[] => {
				try {
					const operation = JSON.parse(line) as Operation;
					return [
						{
							...operation,
							project: operation.project ?? stream.project,
						},
					];
				} catch {
					return [];
				}
			}),
		)
		.filter(({ id }) => {
			if (known.has(id)) return false;
			known.add(id);
			return true;
		})
		.sort(
			(a, b) => Date.parse(b.updated_at ?? "") - Date.parse(a.updated_at ?? ""),
		);
}

export const readPastOperations = (before: number, signal: AbortSignal) =>
	readKeptOperations(`{app="incus", type="operation"}`, before, signal);

/** The failed operations of one instance. */
export const readKeptFailures = (
	{ project, name }: { project: string; name: string },
	before: number,
	signal: AbortSignal,
) =>
	readKeptOperations(
		`{app="incus", type="operation", project=${JSON.stringify(project)}} |= ${JSON.stringify('"status_code":400')} |= ${JSON.stringify(`/1.0/instances/${encodeURIComponent(name)}`)}`,
		before,
		signal,
	);
