// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { formatDateTime, translate } from "@/i18n";
import { type Instance, type InstanceState, request } from "@/monitoring/api";

export interface InstanceDetail extends Instance {
	architecture: string;
	description: string;
	ephemeral: boolean;
	stateful: boolean;
	profiles: string[];
	devices: Devices;
	expanded_config: Record<string, string>;
	location?: string;
	last_used_at?: string;
	state?:
		| (InstanceState & {
				/** -1 when the guest agent of a VM does not answer. */
				processes?: number;
				disk?: Record<string, { usage: number; total: number }> | null;
		  })
		| null;
}

export type Devices = Record<string, Record<string, string>>;

export type InstanceId = { project: string; name: string };

export const instancePath = ({ name, project }: InstanceId, sub = "") => {
	const [path, query] = sub.split("?");
	return `/1.0/instances/${encodeURIComponent(name)}${path}?project=${encodeURIComponent(project)}${query ? `&${query}` : ""}`;
};

export const json = (method: string, body: unknown): RequestInit => ({
	method,
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify(body),
});

export interface Operation {
	status_code: number;
	err?: string;
	metadata?: Record<string, unknown> | null;
}

/** Sends a request and follows its operation to the end, so Incus's refusal is thrown. */
export async function run(path: string, init: RequestInit): Promise<void> {
	const { operation } = await request<unknown>(path, init);
	if (!operation) return;
	const [url, query] = operation.split("?");
	for (;;) {
		const { metadata } = await request<Operation>(
			`${url}/wait?timeout=30${query ? `&${query}` : ""}`,
		);
		if (metadata.status_code < 200) continue;
		if (metadata.status_code !== 200)
			throw new Error(metadata.err || "The operation did not finish.");
		return;
	}
}

export const list = async <T>(path: string, signal?: AbortSignal) =>
	(await request<T[] | null>(path, { signal })).metadata ?? [];

export async function readInstance(
	id: InstanceId,
	signal?: AbortSignal,
): Promise<InstanceDetail> {
	return (
		await request<InstanceDetail>(instancePath(id, "?recursion=1"), { signal })
	).metadata;
}

/** The definition with its ETag, which lets Incus refuse an overwrite of a newer one. */
export async function readDefinition(
	id: InstanceId,
	signal?: AbortSignal,
): Promise<{ instance: InstanceDetail; etag: string }> {
	const response = await fetch(instancePath(id), {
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
	return { instance: body.metadata, etag: response.headers.get("etag") ?? "" };
}

export async function readText(path: string, signal: AbortSignal) {
	const response = await fetch(path, {
		credentials: "include",
		cache: "no-store",
		signal,
	});
	const text = await response.text();
	if (response.ok) return text;
	let error: string | undefined;
	try {
		error = JSON.parse(text).error;
	} catch {
		// Not an Incus error document.
	}
	throw new Error(
		error || translate("Incus answered {status}.", { status: response.status }),
	);
}

export type StateAction = "start" | "stop" | "restart" | "freeze" | "unfreeze";

export const changeState = (
	id: InstanceId,
	action: StateAction,
	force = false,
) =>
	run(
		instancePath(id, "/state"),
		json("PUT", { action, force, timeout: force ? -1 : 30 }),
	);

export const message = (cause: unknown) =>
	cause instanceof Error ? cause.message : String(cause);

export const lastSegment = (url: string) =>
	decodeURIComponent(url.split("?")[0].split("/").pop() ?? "");

/** Incus writes the year 1 for a date that was never set. */
export const formatDate = (value: string | undefined) =>
	value && !value.startsWith("0001")
		? formatDateTime(value, {
				dateStyle: "medium",
				timeStyle: "short",
			})
		: translate("None");
