// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { json, run } from "@/instance/api";
import { request } from "@/monitoring/api";

export interface Certificate {
	certificate: string;
	description: string;
	fingerprint: string;
	name: string;
	projects: string[] | null;
	restricted: boolean;
	type: string;
}

export interface ServerState {
	api_extensions?: string[] | null;
	auth?: string;
	auth_methods?: string[] | null;
	auth_user_method?: string;
	auth_user_name?: string;
	config?: Record<string, string>;
	environment?: { addresses?: string[] };
}

export interface Project {
	name: string;
	config?: Record<string, string>;
}

export const readProjects = (signal?: AbortSignal) =>
	list<Project>("/1.0/projects?recursion=1", signal);

export interface AccessData {
	server: ServerState;
	certificates: Certificate[];
	projects: string[];
}

export async function readTagged<T>(
	url: string,
	signal?: AbortSignal,
): Promise<{ data: T; etag: string }> {
	const response = await fetch(url, {
		credentials: "include",
		cache: "no-store",
		signal,
	});
	const body = await response.json().catch(() => undefined);
	if (!response.ok || !body || body.type === "error")
		throw new Error(
			body?.error ||
				translate("Incus answered {status}.", { status: response.status }),
		);
	return { data: body.metadata, etag: response.headers.get("etag") ?? "" };
}

async function list<T>(path: string, signal?: AbortSignal): Promise<T[]> {
	const { metadata } = await request<T[] | null>(path, { signal });
	return metadata ?? [];
}

export async function readAccess(signal: AbortSignal): Promise<AccessData> {
	const [server, certificates, projects] = await Promise.all([
		readTagged<ServerState>("/1.0", signal),
		list<Certificate>("/1.0/certificates?recursion=1", signal),
		list<Project>("/1.0/projects?recursion=1", signal).catch(() => []),
	]);
	return {
		server: server.data,
		certificates,
		projects: projects
			.map(({ name }) => name)
			.sort((a, b) => a.localeCompare(b)),
	};
}

const certificatePath = (fingerprint: string) =>
	`/1.0/certificates/${encodeURIComponent(fingerprint)}`;

export async function addCertificate(certificate: {
	name: string;
	description: string;
	certificate: string;
	restricted: boolean;
	projects: string[];
}): Promise<void> {
	await run(
		"/1.0/certificates",
		json("POST", { ...certificate, type: "client" }),
	);
}

export function readCertificate(fingerprint: string, signal?: AbortSignal) {
	return readTagged<Certificate>(certificatePath(fingerprint), signal);
}

export async function updateCertificate(
	fingerprint: string,
	change: Pick<Certificate, "name" | "description" | "projects" | "restricted">,
	etag: string,
): Promise<void> {
	await run(certificatePath(fingerprint), {
		...json("PATCH", change),
		headers: {
			"Content-Type": "application/json",
			...(etag && { "If-Match": etag }),
		},
	});
}

export async function replaceCertificate(
	fingerprint: string,
	change: Pick<
		Certificate,
		"certificate" | "name" | "description" | "projects" | "restricted" | "type"
	>,
	etag: string,
): Promise<void> {
	await run(certificatePath(fingerprint), {
		...json("PUT", change),
		headers: {
			"Content-Type": "application/json",
			...(etag && { "If-Match": etag }),
		},
	});
}

export async function deleteCertificate(fingerprint: string): Promise<void> {
	await run(certificatePath(fingerprint), { method: "DELETE" });
}

export function readServerSettings(signal?: AbortSignal) {
	return readTagged<ServerState>("/1.0", signal);
}

export async function saveServerConfig(
	config: Record<string, string>,
	etag: string,
): Promise<void> {
	await run("/1.0", {
		...json("PUT", { config }),
		headers: {
			"Content-Type": "application/json",
			...(etag && { "If-Match": etag }),
		},
	});
}

/** Changes these keys only; Incus applies them together or not at all. */
export async function changeServerConfig(
	config: Record<string, string>,
	etag: string,
): Promise<void> {
	await run("/1.0", {
		...json("PATCH", { config }),
		headers: {
			"Content-Type": "application/json",
			...(etag && { "If-Match": etag }),
		},
	});
}

interface TokenOperation {
	metadata?: {
		addresses?: string[];
		fingerprint?: string;
		secret?: string;
		request?: { name?: string };
	};
}

export interface JoinToken {
	command: string;
	token: string;
}

const quote = (value: string) =>
	/^[A-Za-z0-9._:@%+=/,~-]+$/.test(value)
		? value
		: `'${value.replaceAll("'", "'\\''")}'`;

export async function createJoinToken(
	name: string,
	restricted: boolean,
	projects: string[],
): Promise<JoinToken> {
	const { metadata: operation } = await request<TokenOperation>(
		"/1.0/certificates",
		json("POST", { name, type: "client", token: true, restricted, projects }),
	);
	const data = operation?.metadata;
	if (!data?.secret || !data.fingerprint)
		throw new Error(translate("Incus did not return a token."));
	const client = data.request?.name || name;
	const token = btoa(
		JSON.stringify({
			client_name: client,
			fingerprint: data.fingerprint,
			addresses: data.addresses ?? [],
			secret: data.secret,
			expires_at: "0001-01-01T00:00:00Z",
		}),
	);
	return { token, command: `incus remote add ${quote(client)} ${token}` };
}
