// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import {
	answerError,
	fileHeaders,
	send,
	type Transfer,
} from "@/monitoring/api";

/** Where files are kept: an instance or a volume. */
export interface FileSource {
	/** The same key stands for the same files. */
	key: string;
	url(path: string): string;
	/** Whether the files hold the names of their owners, as a system does. */
	named?: boolean;
}

export interface Stat {
	/** Where the file really is, once links are followed. */
	path: string;
	type: string;
	size: number;
	mode?: string;
	uid?: number;
	gid?: number;
	/** To the second, as Incus writes it. */
	modified?: string;
}

/** What is open: a folder, or one file. */
export interface Place {
	path?: string;
	file?: string;
}

export const join = (folder: string, name: string) =>
	`${folder.replace(/\/$/, "")}/${name}`;

export const nameOf = (path: string) => path.split("/").pop() ?? "";

export const folderOf = (path: string) =>
	path.slice(0, path.lastIndexOf("/")) || "/";

/** Resolves a target, absolute or relative, against a folder. */
export function resolve(folder: string, target: string) {
	const parts: string[] = [];
	const full = target.startsWith("/") ? target : join(folder, target);
	for (const part of full.split("/"))
		if (part === "..") parts.pop();
		else if (part && part !== ".") parts.push(part);
	return `/${parts.join("/")}`;
}

/** Nothing is there, or not any more. */
export class Missing extends Error {}

/** Throws the reason of Incus. */
export async function check(response: Response) {
	if (response.ok) return response;
	const body = await response.json().catch(() => undefined);
	const cause = answerError(response.status, body?.error);
	throw response.status === 404 ? new Missing(cause.message) : cause;
}

const ask = (url: string, init: RequestInit) =>
	fetch(url, { credentials: "include", cache: "no-store", ...init });

function readHeaders(path: string, { headers, status }: Response): Stat {
	const number = (name: string) => {
		const value = headers.get(name);
		return value ? Number(value) : undefined;
	};
	const total = headers.get("content-range")?.split("/")[1];
	return {
		path,
		type: headers.get("x-incus-type") ?? "file",
		size: Number(
			status === 206 && total ? total : (headers.get("content-length") ?? 0),
		),
		mode: headers.get("x-incus-mode") ?? undefined,
		uid: number("x-incus-uid"),
		gid: number("x-incus-gid"),
		modified: headers.get("x-incus-modified") ?? undefined,
	};
}

/** What Incus knows of one path; a link is told as a link. */
export async function stat(
	source: FileSource,
	path: string,
	signal?: AbortSignal,
): Promise<Stat> {
	const url = source.url(path);
	const response = await ask(url, { method: "HEAD", signal });
	// An answer to HEAD has no body, so the reason comes from a short GET.
	if (!response.ok) {
		await check(await ask(url, { headers: { Range: "bytes=0-0" }, signal }));
		throw answerError(response.status);
	}
	return readHeaders(path, response);
}

/** The same, at the end of the links. */
export async function follow(
	source: FileSource,
	path: string,
	signal?: AbortSignal,
): Promise<Stat> {
	let target = path;
	for (let step = 0; step < 16; step++) {
		const found = await stat(source, target, signal);
		if (found.type !== "symlink") return found;
		const link = await check(await ask(source.url(target), { signal }));
		target = resolve(folderOf(target), await link.text());
	}
	throw new Error(translate("This link leads nowhere."));
}

/** Reads some bytes and never more, even from a server that sends the whole file. */
export async function readBytes(
	source: FileSource,
	path: string,
	from: number,
	length: number,
	signal?: AbortSignal,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; stat: Stat }> {
	const response = await ask(source.url(path), {
		headers: { Range: `bytes=${from}-${from + length - 1}` },
		signal,
	});
	// Nothing lies there: the file is empty, or shorter than it was.
	if (response.status === 416)
		return {
			bytes: new Uint8Array(0),
			stat: await stat(source, path, signal),
		};
	await check(response);
	const parts: Uint8Array[] = [];
	let skip = response.status === 206 ? 0 : from;
	let left = length;
	const reader = response.body?.getReader();
	while (reader && left > 0) {
		const { done, value } = await reader.read();
		if (done) break;
		const part = value.subarray(skip, skip + left);
		skip = Math.max(0, skip - value.length);
		left -= part.length;
		if (part.length) parts.push(part);
	}
	void reader?.cancel().catch(() => {});
	const bytes = new Uint8Array(length - left);
	let end = 0;
	for (const part of parts) {
		bytes.set(part, end);
		end += part.length;
	}
	return { bytes, stat: readHeaders(path, response) };
}

/**
 * Writes a file. One that is there keeps its owner and mode, whatever is sent; one that is
 * created takes those of the file it stands for.
 */
export const write = (
	source: FileSource,
	path: string,
	content: Blob | string,
	like?: Stat,
	transfer?: Transfer,
) =>
	send(
		source.url(path),
		content,
		{
			...fileHeaders,
			...(like?.uid !== undefined && { "X-Incus-uid": String(like.uid) }),
			...(like?.gid !== undefined && { "X-Incus-gid": String(like.gid) }),
			...(like?.mode && { "X-Incus-mode": like.mode }),
		},
		transfer,
	);

export const createFolder = async (source: FileSource, path: string) =>
	check(
		await ask(source.url(path), {
			method: "POST",
			headers: { "X-Incus-type": "directory" },
		}),
	);

export const remove = async (
	source: FileSource,
	path: string,
	folder: boolean,
) =>
	check(
		await ask(source.url(path), {
			method: "DELETE",
			headers: folder ? { "X-Incus-force": "true" } : {},
		}),
	);
