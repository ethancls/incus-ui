// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { translate } from "@/i18n";
import { request } from "../monitoring/api.ts";

export interface Progress {
	label: string;
	/** From 0 to 100, when Incus or the browser can tell. */
	percent?: number;
}

export type Report = (progress: Progress) => void;

interface Operation {
	status: string;
	status_code: number;
	description: string;
	err?: string;
	metadata?: Record<string, unknown> | null;
}

const POLL_MS = 500;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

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

/** Waits for a background operation and reports what Incus says about it. */
async function follow(
	url: string,
	report: Report,
): Promise<Record<string, unknown>> {
	for (;;) {
		const { metadata } = await request<Operation>(url);
		if (metadata.status_code >= 400)
			throw new Error(
				metadata.err ||
					translate("{description} failed.", {
						description: metadata.description,
					}),
			);
		if (metadata.status_code === 200) return metadata.metadata ?? {};
		const detail = Object.entries(metadata.metadata ?? {}).find(
			([key, value]) => key.endsWith("progress") && typeof value === "string",
		)?.[1] as string | undefined;
		const percent = detail?.match(/(\d+)%/)?.[1];
		report({
			label: detail ?? metadata.description,
			percent: percent === undefined ? undefined : Number(percent),
		});
		await sleep(POLL_MS);
	}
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
	return operation ? ((await follow(operation, report)) as T) : metadata;
}

/** Sends a file with upload progress, then follows the operation Incus starts. */
export async function upload(
	url: string,
	body: Blob | FormData,
	headers: Record<string, string>,
	report: Report,
	signal: AbortSignal,
): Promise<Record<string, unknown>> {
	const operation = await new Promise<string>((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		const abort = () => xhr.abort();
		xhr.open("POST", url);
		xhr.withCredentials = true;
		for (const [name, value] of Object.entries(headers))
			xhr.setRequestHeader(name, value);
		xhr.upload.onprogress = (event) => {
			if (!event.lengthComputable) return;
			const percent = Math.floor((event.loaded / event.total) * 100);
			report({
				label: translate("Uploading {percent}%", { percent: percent }),
				percent,
			});
		};
		xhr.onload = () => {
			let answer: { type?: string; error?: string; operation?: string } = {};
			try {
				answer = JSON.parse(xhr.responseText);
			} catch {
				// A proxy may answer with something else than JSON.
			}
			if (xhr.status >= 400 || answer.type === "error" || !answer.operation)
				reject(
					new Error(
						answer.error ||
							translate("Incus answered {status}.", { status: xhr.status }),
					),
				);
			else resolve(answer.operation);
		};
		xhr.onerror = () =>
			reject(new Error(translate("The upload was interrupted.")));
		xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
		signal.addEventListener("abort", abort, { once: true });
		report({ label: translate("Uploading"), percent: 0 });
		xhr.send(body);
	});
	return follow(operation, report);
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
