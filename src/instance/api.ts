// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { formatDateTime, translate } from "@/i18n";
import {
	answerError,
	follow,
	followWith,
	type Instance,
	type InstanceState,
	type Report,
	request,
} from "@/monitoring/api";

export type { Operation } from "@/monitoring/api";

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

/** Incus refuses to rename, rebuild or delete an instance that is up. */
export const isUp = ({ status }: { status: string }) =>
	status !== "Stopped" && status !== "Error";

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

/** Sends a request and follows its operation to the end, so Incus's refusal is thrown. */
export async function run(
	path: string,
	init: RequestInit,
	/** Told at once that Incus accepted, then how far it is. */
	report?: Report,
): Promise<void> {
	const { operation } = await request<unknown>(path, init);
	if (!operation) return;
	if (!report) {
		await follow(operation);
		return;
	}
	report({ label: "" });
	await followWith(operation, report);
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
		throw answerError(response.status, body?.error);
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
	throw answerError(response.status, error);
}

export type StateAction = "start" | "stop" | "restart" | "freeze" | "unfreeze";

export const changeState = (
	id: InstanceId,
	action: StateAction,
	force = false,
	report?: Report,
) =>
	run(
		instancePath(id, "/state"),
		json("PUT", { action, force, timeout: force ? -1 : 30 }),
		report,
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
