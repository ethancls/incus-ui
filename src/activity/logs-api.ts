// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { readMembers } from "@/cluster/api";
import { translate } from "@/i18n";
import { Refused, request } from "@/monitoring/api";
import type { Operation } from "./api.ts";
import { createCertificate, pem } from "./certificate.ts";
import {
	fingerprint,
	HISTORY_NAME,
	OWNER as HISTORY_OWNER,
	isEnabled,
	LOGS_ACCESS,
	LOGS_ADDRESS,
	PROJECT,
	pushFile,
	RETENTION_KEY,
	type Retention,
	readFile,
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
/** Where Loki answers, to the gateway only. */
const PORT = 3100;
/** Where the gateway answers, to whoever has the password. */
const GATEWAY_PORT = 3101;
const USERNAME = "incus";
/** Loki runs as this user in its image. */
const OWNER = "10001";
const SETUP_KEY = "user.incus-ui.setup";

/** Keeps the operations Incus never sends to a logger. */
export const OPS_NAME = "incus-ui-ops";
const OPS_INSTANCE = `/1.0/instances/${OPS_NAME}`;
const OPS_IMAGE = "python:3-alpine";
const OPS_ENTRY = "/usr/local/bin/python3 /root/collect.py";

/**
 * Loki knows no passwords, only certificates, and Incus sends it a password
 * only. So it answers the gateway alone, which asks for that password.
 */
const configuration = (retention: Retention) => `auth_enabled: false
server:
  http_listen_port: ${PORT}
  grpc_listen_address: 127.0.0.1
  http_tls_config:
    cert_file: /loki/server.crt
    key_file: /loki/server.key
    client_auth_type: RequireAndVerifyClientCert
    client_ca_file: /loki/gateway.crt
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
 * it may read, and copies each finished operation into Loki. It is also the
 * gateway that lets Incus and the history container reach Loki.
 */
const collector = `import hmac
import http.server
import json
import os
import socketserver
import ssl
import threading
import time
import urllib.error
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
ACCESS = ("Basic " + read("access")).encode()
PROJECTS = [line for line in read("projects").splitlines() if line]

api_tls = ssl.create_default_context(cafile=os.path.join(DIR, "incus-ca.pem"))
api_tls.check_hostname = False
api_tls.load_cert_chain(
    os.path.join(DIR, "client.crt"), os.path.join(DIR, "client.key")
)
loki_tls = ssl.create_default_context(cafile=os.path.join(DIR, "loki.crt"))
loki_tls.check_hostname = False
loki_tls.load_cert_chain(
    os.path.join(DIR, "gateway.crt"), os.path.join(DIR, "gateway.key")
)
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


def ask(path, body=None, timeout=10):
    # Read each time, since Loki moves while this keeps running.
    question = urllib.request.Request(
        read("loki-address") + path,
        data=body,
        headers={"Content-Type": "application/json"},
    )
    with loki.open(question, timeout=timeout) as answer:
        return answer.status, answer.read()


def push(stream, moment, line):
    ask(
        "/loki/api/v1/push",
        json.dumps(
            {"streams": [{"stream": stream, "values": [[str(moment), line]]}]}
        ).encode(),
    )


class Gateway(http.server.BaseHTTPRequestHandler):
    server_version = "incus-ui"
    sys_version = ""
    timeout = 30
    open_paths = {
        "GET": ("/loki/api/v1/labels", "/loki/api/v1/query_range"),
        "POST": ("/loki/api/v1/push",),
    }

    def reply(self, status, body=b""):
        self.send_response(status)
        if status == 401:
            self.send_header("WWW-Authenticate", "Basic")
        if status != 204:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def serve(self):
        given = self.headers.get("Authorization", "").encode("utf-8", "replace")
        if not hmac.compare_digest(given, ACCESS):
            return self.reply(401)
        path, _, query = self.path.partition("?")
        if path == "/ready":
            return self.reply(204)
        if path not in self.open_paths[self.command]:
            return self.reply(404)
        body = None
        if self.command == "POST":
            length = self.headers.get("Content-Length", "")
            if not length.isdecimal() or int(length) > 16 * 1024 * 1024:
                return self.reply(413)
            body = self.rfile.read(int(length))
        try:
            status, answer = ask(path + "?" + query if query else path, body, 20)
        except urllib.error.HTTPError as problem:
            # Incus never reads an answer, and keeps the line open until it does.
            answer = problem.read() if self.command == "GET" else b""
            status = problem.code
        except Exception as problem:
            trouble(problem)
            # Incus sends again what met a server error.
            status, answer = 502, b""
        self.reply(status, answer)

    do_GET = do_POST = serve

    def log_message(self, *_):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def handle_error(self, *_):
        pass


def serve():
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(
        os.path.join(DIR, "gateway.crt"), os.path.join(DIR, "gateway.key")
    )
    server = Server(("127.0.0.1", ${GATEWAY_PORT}), Gateway)
    # Each thread greets its own visitor, so a silent one delays nobody.
    server.socket = tls.wrap_socket(
        server.socket, server_side=True, do_handshake_on_connect=False
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()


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


serve()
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
	/** Whoever reads the address of the logs can read them too. */
	exposed?: boolean;
}

const LOGGER_ADDRESS = `${LOGGER}.target.address`;

/**
 * Whether the address of the logs opens them by itself, as before they had a
 * password. Incus hides passwords from those who may not change it, not addresses.
 */
export const logsExposed = (config: Record<string, string> = {}) =>
	(URL.parse(config[LOGGER_ADDRESS] ?? "")?.pathname.length ?? 0) > 1;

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

const setupOf = (host: string, retention: Retention, projects: string[]) =>
	fingerprint({
		host,
		configuration: configuration(retention),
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
		exposed: logsExposed(server.config),
		outdated:
			!ops ||
			!server.config?.[`${LOGGER}.target.type`] ||
			!server.config[`${LOGGER}.target.username`] ||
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

const pause = (milliseconds: number) =>
	new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Replaces the logger in two changes. A member whose only logger is replaced at
 * once may stop handing it events until its next change: it still counts on the
 * listener it is closing. Without a logger for a moment, it opens a new one.
 */
async function replaceLogger(values: Record<string, string>) {
	await setLogger({ "target.type": "" });
	await pause(2000);
	await setLogger(values);
}

/** Settings of the logger, all emptied to remove it. */
const noLogger = {
	"target.type": "",
	"target.address": "",
	"target.username": "",
	"target.password": "",
	"target.ca_cert": "",
	types: "",
};

async function removeOpsCertificates(except?: string) {
	const { metadata } = await request<
		{ fingerprint: string; name: string; type: string }[] | null
	>("/1.0/certificates?recursion=1");
	for (const item of metadata ?? [])
		if (
			item.name === OPS_NAME &&
			item.type === "client" &&
			item.fingerprint !== except
		)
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

/** Whether the collector already runs on the member and the pool of the logs. */
async function isBeside({ member, pool }: Placement): Promise<boolean> {
	if (!(await isEnabled(undefined, OPS_NAME))) return false;
	const { metadata } = await request<Container>(`${OPS_INSTANCE}?${PROJECT}`);
	return metadata.location === member && rootPool(metadata) === pool;
}

const rootPool = ({ expanded_devices }: Container) =>
	Object.values(expanded_devices ?? {}).find(
		({ type, path }) => type === "disk" && path === "/",
	)?.pool;

/** Opens a port of the member for one of these containers. */
const proxy = (host: string, port: number) => ({
	type: "proxy",
	listen: `tcp:${host}:${port}`,
	connect: `tcp:127.0.0.1:${port}`,
});

/** A container reads its settings when it starts. */
async function restart(instance: string) {
	const { metadata } = await request<{ status: string }>(
		`${instance}/state?${PROJECT}`,
	);
	await run(`${instance}/state?${PROJECT}`, "PUT", {
		action: metadata.status === "Running" ? "restart" : "start",
		timeout: 30,
	});
}

/**
 * Sets up the collector that copies operations into Loki and lets others reach
 * it, beside the logs container. Incus gives a certificate access to the
 * projects only, as the one it sends logs with gives nothing else. Returns the
 * fingerprint of that certificate; earlier ones still work.
 */
async function setUpOps(
	server: Server,
	host: string,
	placement: Placement,
	beside: boolean,
	files: Record<string, string>,
): Promise<string> {
	const projects = await readProjects();
	const client = await createCertificate(OPS_NAME);
	await run("/1.0/certificates", "POST", {
		type: "client",
		name: OPS_NAME,
		certificate: client.certificate,
		restricted: true,
		projects,
	});
	if (!beside) {
		await removeOpsContainer();
		await createContainer(
			OPS_NAME,
			translate("Operations history for the web interface"),
			OPS_IMAGE,
			placement,
		);
	}
	// A port already taken is refused here, before anything else changes.
	await run(`${OPS_INSTANCE}?${PROJECT}`, "PATCH", {
		config: { "oci.entrypoint": OPS_ENTRY },
		devices: { gateway: proxy(host, GATEWAY_PORT) },
	});
	for (const [path, content] of Object.entries({
		"/root/collect.py": collector,
		"/root/projects": projects.join("\n"),
		"/root/incus-ca.pem": server.environment.certificate,
		"/root/client.crt": pem("CERTIFICATE", client.certificate),
		"/root/client.key": client.key,
		...files,
	}))
		await pushFile(OPS_INSTANCE, path, content, "0");
	await restart(OPS_INSTANCE);
	const digest = await crypto.subtle.digest(
		"SHA-256",
		Uint8Array.from(atob(client.certificate), (byte) => byte.charCodeAt(0)),
	);
	return hex(new Uint8Array(digest));
}

const hex = (bytes: Uint8Array) =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** How the history container asks the gateway, with a password only it reads. */
const WGET = `wget -qO- --no-check-certificate --header "Authorization: Basic $(cat ${LOGS_ACCESS} 2>/dev/null)"`;

/** Waits until an address of the gateway answers, a restart takes some seconds. */
async function waitFor(
	address: string,
	expected: string,
	problem: string,
): Promise<void> {
	for (let attempt = 0; attempt < 25; attempt++) {
		const { output, return: code } = (await run(
			`/1.0/instances/${HISTORY_NAME}/exec?${PROJECT}`,
			"POST",
			{
				command: ["/bin/sh", "-c", `${WGET} -T 4 "$1"`, "sh", address],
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
		if (!code && answer.includes(expected)) return;
		await pause(2000);
	}
	throw new Error(problem);
}

/**
 * Brings the logs up to date, keeping what is stored. The gateway comes first,
 * in front of Loki as it is, then Incus sends through it, and only then does
 * Loki stop answering anyone else. Logs whose address was their secret work at
 * every step, and get their former settings back when one fails.
 *
 * It ends once every member has sent something, or names those that did not.
 */
export async function setUpLogs(kept?: Retention): Promise<void> {
	const [server, container, projects] = await Promise.all([
		readServer(),
		readContainer(),
		readProjects(),
	]);
	const config = server.config ?? {};
	const setting = (key: string) => config[`${LOGGER}.${key}`] ?? "";
	const retention = kept ?? retentionOf(container.config);
	const api = await readMemberUrl(server.environment, container.location);
	const host = new URL(api).hostname;
	const address = `https://${host}:${GATEWAY_PORT}`;
	const loki = `https://${host}:${PORT}`;
	const former = setting("target.address").startsWith(`${loki}/`)
		? {
				path: new URL(setting("target.address")).pathname,
				configuration: await readFile(INSTANCE, "/loki/loki.yaml"),
			}
		: undefined;
	const placement: Placement = {
		member: container.location,
		pool: rootPool(container),
		memory: "256MiB",
	};
	const beside = await isBeside(placement);
	const undo: (() => Promise<unknown>)[] = [];
	let fingerprint: string;
	let logger: Record<string, string>;

	try {
		let certificate = setting("target.ca_cert");
		let password = setting("target.password");
		const known =
			beside &&
			setting("target.type") === "loki" &&
			setting("target.address") === address &&
			setting("target.username") === USERNAME &&
			setting("types") === "lifecycle,logging" &&
			password !== "" &&
			certificate !== "";
		const files: Record<string, string> = {
			"/root/incus-address": api,
			"/root/loki-address": loki + (former?.path ?? ""),
			"/root/loki.crt": await ownCertificate(host),
		};
		if (!known) {
			const gateway = await createCertificate(LOGS_NAME, host);
			certificate = pem("CERTIFICATE", gateway.certificate);
			password = hex(crypto.getRandomValues(new Uint8Array(32)));
			files["/root/gateway.crt"] = certificate;
			files["/root/gateway.key"] = gateway.key;
		}
		const access = btoa(`${USERNAME}:${password}`);
		files["/root/access"] = access;
		fingerprint = await setUpOps(server, host, placement, beside, files);

		const history = `/1.0/instances/${HISTORY_NAME}`;
		await pushFile(history, LOGS_ACCESS, access, HISTORY_OWNER);
		await waitFor(
			`${address}/ready`,
			"",
			translate("Access to the logs did not start."),
		);
		await pushFile(history, LOGS_ADDRESS, address, HISTORY_OWNER);
		logger = {
			"target.type": "loki",
			"target.address": address,
			"target.username": USERNAME,
			"target.password": password,
			"target.ca_cert": certificate,
			types: "lifecycle,logging",
		};
		if (!known) {
			if (former)
				undo.push(() =>
					replaceLogger(
						Object.fromEntries(
							Object.keys(noLogger).map((key) => [key, setting(key)]),
						),
					),
				);
			await replaceLogger(logger);
		}

		const answers = () =>
			waitFor(
				`${address}/loki/api/v1/labels`,
				'"status":"success"',
				translate("Loki did not start."),
			);
		const configure = (content: string) =>
			pushFile(INSTANCE, "/loki/loki.yaml", content, OWNER);
		const reach = (path = "") =>
			pushFile(OPS_INSTANCE, "/root/loki-address", loki + path, "0");
		const { configuration: previous, path } = former ?? {};
		if (previous)
			undo.push(async () => {
				await configure(previous);
				await reach(path);
				await restart(INSTANCE);
				await answers();
			});
		await pushFile(INSTANCE, "/loki/gateway.crt", certificate, OWNER);
		await configure(configuration(retention));
		await run(`${INSTANCE}?${PROJECT}`, "PATCH", {
			config: {
				"oci.entrypoint": "/usr/bin/loki -config.file=/loki/loki.yaml",
			},
			devices: { loki: proxy(host, PORT) },
		});
		await restart(INSTANCE);
		await reach();
		await answers();
	} catch (cause) {
		if (!former) throw cause;
		try {
			for (const step of undo.reverse()) await step();
		} catch {
			throw cause;
		}
		if (cause instanceof Refused) throw cause;
		throw new Error(
			`${cause instanceof Error ? cause.message.replace(/\.?$/, ".") : cause} ${translate("The previous access stays in place.")}`,
		);
	}
	await run(`${INSTANCE}?${PROJECT}`, "PATCH", {
		config: { [RETENTION_KEY]: retention },
	});
	await removeOpsCertificates(fingerprint);
	if ((await findSilent(server, fingerprint)).length) {
		await replaceLogger(logger);
		const silent = await findSilent(server, fingerprint);
		if (silent.length)
			throw new Error(
				translate("No logs arrive from {names}.", { names: silent.join(", ") }),
			);
	}
	await run(`${INSTANCE}?${PROJECT}`, "PATCH", {
		config: { [SETUP_KEY]: await setupOf(host, retention, projects) },
	});
}

/**
 * The members whose events do not reach Loki. Each one tells when a certificate
 * changes, so writing the one of the collector again makes them all speak.
 */
async function findSilent(
	{ environment }: Server,
	fingerprint: string,
): Promise<string[]> {
	const members = environment.server_clustered
		? (await readMembers())
				.filter(({ status }) => status === "Online")
				.map(({ server_name }) => server_name)
		: [environment.server_name];
	let silent = members;
	for (let attempt = 0; attempt < 15 && silent.length; attempt++) {
		// Again now and then, for a member that was still changing.
		if (attempt % 5 === 0)
			await run(`/1.0/certificates/${fingerprint}`, "PATCH", {
				name: OPS_NAME,
			});
		await pause(2000);
		const { data } = await queryLoki(
			`{app="incus", type="lifecycle"} |= "certificate-updated" |= "${fingerprint}"`,
			// The clock of this browser may be late.
			Date.now() + 3_600_000,
			new AbortController().signal,
		);
		const heard = new Set(data.result.map(({ stream }) => stream.instance));
		silent = environment.server_clustered
			? members.filter((name) => !heard.has(name))
			: heard.size
				? []
				: members;
	}
	return silent;
}

/** The certificate Loki answers with, made once. */
async function ownCertificate(host: string): Promise<string> {
	const known = await readFile(INSTANCE, "/loki/server.crt");
	if (known) return known;
	const own = await createCertificate(LOGS_NAME, host);
	const certificate = pem("CERTIFICATE", own.certificate);
	await pushFile(INSTANCE, "/loki/server.key", own.key, OWNER);
	await pushFile(INSTANCE, "/loki/server.crt", certificate, OWNER);
	return certificate;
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
	await removeOpsCertificates();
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
 * shell and wget. The password stays inside it, never in the browser.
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
				`${WGET} -T 20 "$(cat ${LOGS_ADDRESS})/loki/api/v1/query_range?$1"`,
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
			// Before the logs had a password, the address in it was the secret.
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
