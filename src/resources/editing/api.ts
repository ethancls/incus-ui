// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import { json, run } from "@/instance/api";

export type Config = Record<string, string>;
export type Devices = Record<string, Config>;

/** A definition with its ETag, which lets Incus refuse an overwrite of a newer one. */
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

export const put = (url: string, body: unknown, etag: string) =>
	run(url, {
		...json("PUT", body),
		headers: {
			"Content-Type": "application/json",
			...(etag && { "If-Match": etag }),
		},
	});

export const patch = (url: string, body: unknown, etag = "") =>
	run(url, {
		...json("PATCH", body),
		headers: {
			"Content-Type": "application/json",
			...(etag && { "If-Match": etag }),
		},
	});

export const post = (url: string, body: unknown = {}) =>
	run(url, json("POST", body));

export const destroy = (url: string) => run(url, { method: "DELETE" });

/** The text of a plain answer, such as a log. */
export async function readText(url: string, signal?: AbortSignal) {
	const response = await fetch(url, {
		credentials: "include",
		cache: "no-store",
		signal,
	});
	const text = await response.text();
	if (response.ok) return text;
	let reason = "";
	try {
		reason = JSON.parse(text).error;
	} catch {
		// The refusal is not always JSON.
	}
	throw new Error(
		reason ||
			translate("Incus answered {status}.", { status: response.status }),
	);
}
