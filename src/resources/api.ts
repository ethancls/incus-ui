// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ResourceScope } from "../../shared/data/src/index.ts";
import { request } from "../monitoring/api.ts";

export interface Image {
	fingerprint: string;
	project: string;
	type: "container" | "virtual-machine";
	architecture: string;
	size: number;
	uploaded_at: string;
	last_used_at: string;
	auto_update: boolean;
	public: boolean;
	cached: boolean;
	aliases: { name: string }[] | null;
	properties: Record<string, string> | null;
	/** Where Incus downloaded it from, for an image it keeps up to date. */
	update_source?: { alias?: string } | null;
}

export interface Profile {
	name: string;
	project: string;
	description: string;
	config: Record<string, string> | null;
	devices: Record<string, Record<string, string>> | null;
	used_by: string[] | null;
}

export interface Network {
	name: string;
	project: string;
	type: string;
	managed: boolean;
	status: string;
	description: string;
	config: Record<string, string> | null;
	used_by: string[] | null;
}

export interface Pool {
	name: string;
	driver: string;
	description: string;
	config: Record<string, string> | null;
	used_by: string[] | null;
	status: string;
	space?: { used: number; total: number };
	volumes?: number;
}

export interface Certificate {
	fingerprint: string;
	name: string;
	type: string;
	restricted: boolean;
}

export interface Volume {
	name: string;
	project: string;
	pool: string;
	type: string;
	content_type: string;
	description: string;
	config: Record<string, string> | null;
	created_at: string;
	location?: string;
	used_by: string[] | null;
}

export interface Bucket {
	name: string;
	project: string;
	pool: string;
	description: string;
	s3_url: string;
	/** The member that holds the bucket, on a cluster. */
	location?: string;
	config: Record<string, string> | null;
}

export interface ServerDetails {
	api_extensions: string[] | null;
	environment: Record<string, unknown>;
}

function scoped(scope: ResourceScope): string {
	const query = new URLSearchParams({ recursion: "1" });
	if (scope.allProjects) query.set("all-projects", "true");
	else if (scope.project) query.set("project", scope.project);
	return query.toString();
}

async function list<T>(path: string, signal: AbortSignal): Promise<T[]> {
	const { metadata } = await request<T[] | null>(path, { signal });
	return metadata ?? [];
}

export const readImages = (scope: ResourceScope, signal: AbortSignal) =>
	list<Image>(`/1.0/images?${scoped(scope)}`, signal);

export const readProfiles = (scope: ResourceScope, signal: AbortSignal) =>
	list<Profile>(`/1.0/profiles?${scoped(scope)}`, signal);

export const readNetworks = (scope: ResourceScope, signal: AbortSignal) =>
	list<Network>(`/1.0/networks?${scoped(scope)}`, signal);

const poolPath = (name: string) =>
	`/1.0/storage-pools/${encodeURIComponent(name)}`;

export async function readStoragePools(
	scope: ResourceScope,
	signal: AbortSignal,
): Promise<Pool[]> {
	const pools = await list<Pool>("/1.0/storage-pools?recursion=1", signal);
	return Promise.all(
		pools.map(async (pool) => {
			const [resources, volumes] = await Promise.allSettled([
				request<{ space: Pool["space"] }>(`${poolPath(pool.name)}/resources`, {
					signal,
				}),
				list<unknown>(
					`${poolPath(pool.name)}/volumes?${scoped(scope)}`,
					signal,
				),
			]);
			return {
				...pool,
				...(resources.status === "fulfilled" && {
					space: resources.value.metadata.space,
				}),
				...(volumes.status === "fulfilled" && {
					volumes: volumes.value.length,
				}),
			};
		}),
	);
}

/** Incus lists volumes and buckets one pool at a time; a failing pool does not hide the others. */
async function perPool<T>(
	kind: "volumes" | "volumes/custom" | "buckets",
	scope: ResourceScope,
	signal: AbortSignal,
): Promise<(T & { pool: string })[]> {
	const pools = await list<Pool>("/1.0/storage-pools?recursion=1", signal);
	const results = await Promise.allSettled(
		pools.map(async ({ name }) => {
			const items = await list<T>(
				`${poolPath(name)}/${kind}?${scoped(scope)}`,
				signal,
			);
			return items.map((item) => ({ ...item, pool: name }));
		}),
	);
	const failed = results.find((result) => result.status === "rejected");
	if (failed && results.every((result) => result.status === "rejected"))
		throw failed.reason;
	return results.flatMap((result) =>
		result.status === "fulfilled" ? result.value : [],
	);
}

export const readVolumes = async (scope: ResourceScope, signal: AbortSignal) =>
	(await perPool<Volume>("volumes", scope, signal)).filter(
		(volume) => volume.content_type !== "iso",
	);

export const readIsos = async (scope: ResourceScope, signal: AbortSignal) =>
	(await perPool<Volume>("volumes/custom", scope, signal)).filter(
		(volume) => volume.content_type === "iso",
	);

export const readBuckets = (scope: ResourceScope, signal: AbortSignal) =>
	perPool<Bucket>("buckets", scope, signal);

const inProject = (path: string, project: string) =>
	`${path}?project=${encodeURIComponent(project)}`;

async function remove(path: string): Promise<void> {
	const { operation } = await request<unknown>(path, { method: "DELETE" });
	if (!operation) return;
	const { metadata } = await request<{ status_code: number; err?: string }>(
		`${operation}/wait?timeout=60`,
	);
	if (metadata.status_code !== 200)
		throw new Error(metadata.err || "The deletion did not finish.");
}

export const deleteImage = ({ fingerprint, project }: Image) =>
	remove(inProject(`/1.0/images/${encodeURIComponent(fingerprint)}`, project));

export const deleteProfile = ({ name, project }: Profile) =>
	remove(inProject(`/1.0/profiles/${encodeURIComponent(name)}`, project));

export const deleteNetwork = ({ name, project }: Network) =>
	remove(inProject(`/1.0/networks/${encodeURIComponent(name)}`, project));

export const deletePool = ({ name }: Pool) => remove(poolPath(name));

export const deleteVolume = ({ name, pool, project }: Volume) =>
	remove(
		inProject(
			`${poolPath(pool)}/volumes/custom/${encodeURIComponent(name)}`,
			project,
		),
	);

export const deleteBucket = ({ name, pool, project }: Bucket) =>
	remove(
		inProject(`${poolPath(pool)}/buckets/${encodeURIComponent(name)}`, project),
	);

export const readCertificates = (signal: AbortSignal) =>
	list<Certificate>("/1.0/certificates?recursion=1", signal);

export async function readServerDetails(
	signal: AbortSignal,
): Promise<ServerDetails> {
	return (await request<ServerDetails>("/1.0", { signal })).metadata;
}
