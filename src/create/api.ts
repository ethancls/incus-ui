// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { translate } from "@/i18n";
import { sentOf } from "../layout/task.ts";
import { followWith, type Report, request, send } from "../monitoring/api.ts";

export type { Report } from "../monitoring/api.ts";

export function path(
	parts: string[],
	query: Record<string, string | undefined> = {},
): string {
	const search = new URLSearchParams(
		Object.entries(query).filter(
			(entry): entry is [string, string] => entry[1] !== undefined,
		),
	).toString();
	const base = `/1.0/${parts.map(encodeURIComponent).join("/")}`;
	return search ? `${base}?${search}` : base;
}

export async function list<T>(url: string, signal?: AbortSignal): Promise<T[]> {
	const { metadata } = await request<T[] | null>(url, { signal });
	return metadata ?? [];
}

/** Posts and, when Incus answers with an operation, follows it to the end. */
export async function create<T = Record<string, unknown>>(
	url: string,
	body: unknown,
	report: Report,
): Promise<T> {
	report({ label: translate("Sending") });
	const { metadata, operation } = await request<T>(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	return operation
		? (((await followWith(operation, report)).metadata ?? {}) as T)
		: metadata;
}

/** Sends a file with upload progress, then follows the operation Incus starts. */
export async function upload(
	url: string,
	body: Blob | FormData,
	headers: Record<string, string>,
	report: Report,
	signal: AbortSignal,
): Promise<Record<string, unknown>> {
	report({ label: "", percent: 0, cancel: true });
	const { operation } = await send(url, body, headers, {
		signal,
		onProgress: (sent, total) =>
			report(
				sent < total
					? {
							label: sentOf(sent, total),
							percent: Math.floor((sent / total) * 100),
							cancel: true,
						}
					: { label: translate("The server is finishing"), cancel: true },
			),
	});
	if (!operation) throw new Error(translate("The operation did not finish."));
	const { metadata } = await followWith(operation, (current) =>
		report({
			...current,
			label: current.label || translate("The server is finishing"),
		}),
	);
	return metadata ?? {};
}

/** One request per URL, shared by every form asking for the same list. */
const pending = new Map<string, Promise<unknown[]>>();

/** Reads again when the URL changes; an empty URL reads nothing. */
export function useList<T>(url: string | undefined) {
	const [state, setState] = useState<{
		url?: string;
		data?: T[];
		error?: string;
	}>({});
	useEffect(() => {
		if (!url) return;
		const abort = new AbortController();
		let reading = pending.get(url);
		if (!reading) {
			reading = list<T>(url).catch((cause) => {
				throw cause;
			});
			pending.set(url, reading);
		}
		reading.then(
			(data) => {
				pending.delete(url);
				if (!abort.signal.aborted) setState({ url, data: data as T[] });
			},
			(cause: Error) => {
				pending.delete(url);
				if (!abort.signal.aborted) setState({ url, error: cause.message });
			},
		);
		return () => abort.abort();
	}, [url]);
	return state.url === url ? state : {};
}
