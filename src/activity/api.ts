// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { request } from "@/monitoring/api";

export interface Operation {
	id: string;
	class?: string;
	description?: string;
	created_at: string;
	updated_at: string;
	status: string;
	status_code: number;
	resources?: Record<string, string[]> | null;
	metadata?: Record<string, unknown> | null;
	may_cancel?: boolean;
	err?: string;
	location?: string;
	/** Added by this page; Incus sends it around the operation. */
	project?: string;
}

export interface Requestor {
	username?: string;
	protocol?: string;
	address?: string;
}

export interface Warning {
	uuid: string;
	project: string;
	type: string;
	severity: string;
	status: string;
	count: number;
	last_message: string;
	first_seen_at: string;
	last_seen_at: string;
	entity_url?: string;
	location?: string;
}

export async function readOperations(
	signal?: AbortSignal,
): Promise<Operation[]> {
	const read = async (project: string) => {
		const { metadata } = await request<Record<string, Operation[]> | null>(
			`/1.0/operations?recursion=1&${project}`,
			{ signal },
		);
		return Object.values(metadata ?? {}).flat();
	};
	const { metadata } = await request<string[] | null>("/1.0/projects", {
		signal,
	});
	const names = (metadata ?? []).map((path) => path.split("/").at(-1) ?? "");
	// Asking per project is the only way to learn which project an operation is in.
	const lists = await Promise.all(
		names.map(async (name) => {
			const list = await read(`project=${encodeURIComponent(name)}`);
			return list.map((operation) => ({ ...operation, project: name }));
		}),
	);
	return lists.flat();
}

export async function cancelOperation(id: string): Promise<void> {
	await request(`/1.0/operations/${encodeURIComponent(id)}`, {
		method: "DELETE",
	});
}

export async function readOperation(
	id: string,
	signal?: AbortSignal,
): Promise<Operation> {
	const { metadata } = await request<Operation>(
		`/1.0/operations/${encodeURIComponent(id)}`,
		{ signal },
	);
	return metadata;
}

/** Names the trusted certificates, so events can say who acted. */
export async function readCertificateNames(): Promise<Record<string, string>> {
	const { metadata } = await request<
		{ fingerprint: string; name: string }[] | null
	>("/1.0/certificates?recursion=1");
	return Object.fromEntries(
		(metadata ?? []).map((item) => [item.fingerprint, item.name]),
	);
}

export async function readWarnings(signal: AbortSignal): Promise<Warning[]> {
	const { metadata } = await request<Warning[] | null>(
		"/1.0/warnings?recursion=1",
		{ signal },
	);
	return metadata ?? [];
}

export async function acknowledgeWarning(uuid: string): Promise<void> {
	await request(`/1.0/warnings/${encodeURIComponent(uuid)}`, {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ status: "acknowledged" }),
	});
}

export async function readWarning(
	uuid: string,
	signal?: AbortSignal,
): Promise<Warning> {
	const { metadata } = await request<Warning>(
		`/1.0/warnings/${encodeURIComponent(uuid)}`,
		{ signal },
	);
	return metadata;
}

export async function patchWarning(
	uuid: string,
	body: { status: string },
): Promise<void> {
	await request(`/1.0/warnings/${encodeURIComponent(uuid)}`, {
		method: "PATCH",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

export async function deleteWarning(uuid: string): Promise<void> {
	await request(`/1.0/warnings/${encodeURIComponent(uuid)}`, {
		method: "DELETE",
	});
}
