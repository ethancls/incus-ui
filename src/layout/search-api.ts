// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { readClustering, readMembers } from "@/cluster/api";
import { translate } from "@/i18n";
import { list } from "@/instance/api";
import {
	type Bucket,
	type Image,
	type Network,
	type Profile,
	readBuckets,
	readImages,
	readIsos,
	readNetworks,
	readProfiles,
	readVolumes,
	type Volume,
} from "@/resources/api";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import { getPreference, setPreference } from "./preferences";

export type IconName =
	| "access"
	| "acl"
	| "activity"
	| "addressSets"
	| "allocations"
	| "buckets"
	| "cluster"
	| "container"
	| "disc"
	| "images"
	| "instances"
	| "integrations"
	| "machine"
	| "networks"
	| "overview"
	| "profiles"
	| "project"
	| "server"
	| "storage"
	| "storageHome"
	| "volumes"
	| "zones";

export interface SearchEntry {
	id: string;
	group: string;
	name: string;
	kind: string;
	detail?: string;
	icon: IconName;
	to: string;
	params?: Record<string, string>;
	search?: Record<string, string>;
	/** Extra lowercase terms matched besides the name. */
	terms?: string[];
}

export interface SearchGroup {
	label: string;
	items: SearchEntry[];
}

const page = (
	name: string,
	to: string,
	icon: IconName,
	...terms: string[]
): SearchEntry => ({
	id: `page:${to}`,
	group: "Pages",
	name,
	kind: "Page",
	icon,
	to,
	terms: [to, ...terms],
});

const pageTo = (
	name: string,
	to: string,
	search: Record<string, string>,
	icon: IconName,
	...terms: string[]
): SearchEntry => ({
	id: `page:${to}?${new URLSearchParams(search)}`,
	group: "Pages",
	name,
	kind: "Page",
	icon,
	to,
	search,
	terms: [to, ...terms],
});

/** Every sidebar destination, plus the settings sub-page under Access. */
export const PAGES: SearchEntry[] = [
	page(
		"Overview",
		"/",
		"overview",
		"home",
		"dashboard",
		"accueil",
		"vue d'ensemble",
	),
	page(
		"Activity",
		"/activity",
		"activity",
		"events",
		"operations",
		"warnings",
		"logs",
		"journaux",
	),
	page(
		"Instances",
		"/instances",
		"instances",
		"containers",
		"vms",
		"backups",
		"backup",
		"sauvegardes",
		"sauvegarde",
		"snapshots",
		"instantanes",
		"ports",
		"port",
		"redirections",
	),
	page("Containers", "/instances/containers", "container", "instances"),
	page(
		"Virtual machines",
		"/instances/virtual-machines",
		"machine",
		"instances",
		"vms",
	),
	page("Images", "/images", "images", "aliases", "alias"),
	page("Profiles", "/profiles", "profiles"),
	page("Networks", "/networks", "networks", "ports", "port"),
	page("ACLs", "/networks/acls", "acl", "network"),
	page("Address sets", "/networks/address-sets", "addressSets", "network"),
	page("Zones", "/networks/zones", "zones", "network", "dns"),
	page(
		"Allocations",
		"/networks/allocations",
		"allocations",
		"network",
		"dhcp",
	),
	page(
		"Integrations",
		"/networks/integrations",
		"integrations",
		"network",
		"ovn",
	),
	page("Storage", "/storage", "storageHome", "storage", "stockage"),
	page(
		"Pools",
		"/storage-pools",
		"storage",
		"pools",
		"storage pools",
		"pools de stockage",
		"pool",
		"storage",
		"disk",
		"disks",
		"disque",
		"disques",
	),
	page(
		"Volumes",
		"/storage/volumes",
		"volumes",
		"storage",
		"disk",
		"disks",
		"disque",
		"disques",
	),
	page("Buckets", "/storage/buckets", "buckets", "storage", "s3"),
	page(
		"ISOs",
		"/storage/isos",
		"disc",
		"storage",
		"images",
		"iso",
		"isos",
		"image iso",
	),
	page("Projects", "/projects", "project"),
	page("Cluster", "/cluster", "cluster", "members", "servers", "membres"),
	page("Server", "/settings", "server", "settings"),
	pageTo(
		"Server configuration",
		"/settings",
		{ tab: "configuration" },
		"server",
		"configuration",
		"settings",
		"configuration du serveur",
	),
	pageTo(
		"Server history",
		"/settings",
		{ tab: "history" },
		"server",
		"history",
		"historique",
		"logs",
		"journaux",
		"metrics",
	),
	page(
		"Access",
		"/access",
		"access",
		"certificates",
		"tokens",
		"invite",
		"invitation",
		"connection",
		"connexion",
	),
	page(
		"Settings",
		"/access/settings",
		"access",
		"access",
		"settings",
		"oidc",
		"sso",
		"connection",
		"connexion",
	),
];

interface InstanceRow {
	name: string;
	project: string;
	type: "container" | "virtual-machine";
}

interface NamedRow {
	name: string;
	project: string;
}

interface PoolRow {
	name: string;
	driver: string;
}

interface ProjectRow {
	name: string;
}

interface MemberRow {
	server_name: string;
	status: string;
}

const scopedQuery = (scope: ResourceScope): string => {
	const query = new URLSearchParams({ recursion: "1" });
	if (scope.allProjects) query.set("all-projects", "true");
	else if (scope.project) query.set("project", scope.project);
	return query.toString();
};

/** Matches the row keys the resource pages use to open one item. */
const scopedId = (row: {
	project: string;
	name: string;
	pool?: string;
	type?: string;
}) => [row.project, row.pool, row.type, row.name].join("/");

const scopeDetail = (pool: string, project: string) =>
	pool === project ? pool : `${pool} · ${project}`;

const instanceEntry = (item: InstanceRow): SearchEntry => ({
	id: `instance:${item.project}:${item.name}`,
	group: "Instances",
	name: item.name,
	kind: item.type === "virtual-machine" ? "Virtual machine" : "Container",
	detail: item.project,
	icon: item.type === "virtual-machine" ? "machine" : "container",
	to: "/instances/$project/$name",
	params: { project: item.project, name: item.name },
});

const imageEntry = (image: Image): SearchEntry => {
	const aliases = image.aliases?.map(({ name }) => name) ?? [];
	const description = image.properties?.description ?? "";
	return {
		id: `image:${image.project}:${image.fingerprint}`,
		group: "Images",
		name: description || aliases[0] || image.fingerprint.slice(0, 12),
		kind: "Image",
		detail: image.project,
		icon: "images",
		to: "/images",
		search: { image: image.fingerprint },
		terms: [...aliases, description, image.fingerprint],
	};
};

const profileEntry = (profile: Profile): SearchEntry => ({
	id: `profile:${profile.project}:${profile.name}`,
	group: "Profiles",
	name: profile.name,
	kind: "Profile",
	detail: profile.project,
	icon: "profiles",
	to: "/profiles",
	search: { item: scopedId(profile) },
});

const networkEntry = (network: Network): SearchEntry => ({
	id: `network:${network.project}:${network.name}`,
	group: "Networks",
	name: network.name,
	kind: "Network",
	detail: network.project,
	icon: "networks",
	to: "/networks",
	search: { network: network.name },
});

const namedEntries = (
	rows: NamedRow[],
	kind: "acl" | "addressSets" | "zones",
	group: string,
	label: string,
	to: string,
	icon: IconName,
): SearchEntry[] =>
	rows.map((row) => ({
		id: `${kind}:${row.project}:${row.name}`,
		group,
		name: row.name,
		kind: label,
		detail: row.project,
		icon,
		to,
		search: { item: `${row.project}/${row.name}` },
	}));

const volumeEntry = (
	volume: Volume,
	group: "Volumes" | "ISOs",
	kind: "Volume" | "ISO",
	to: "/storage/volumes" | "/storage/isos",
	icon: IconName,
): SearchEntry => ({
	id: `${kind.toLowerCase()}:${volume.project}:${volume.pool}:${volume.type}:${volume.name}`,
	group,
	name: volume.name,
	kind,
	detail: scopeDetail(volume.pool, volume.project),
	icon,
	to,
	search: { item: scopedId(volume) },
});

const bucketEntry = (bucket: Bucket): SearchEntry => ({
	id: `bucket:${bucket.project}:${bucket.pool}:${bucket.name}`,
	group: "Buckets",
	name: bucket.name,
	kind: "Bucket",
	detail: scopeDetail(bucket.pool, bucket.project),
	icon: "buckets",
	to: "/storage/buckets",
	search: { item: scopedId(bucket) },
});

const poolEntry = (pool: PoolRow): SearchEntry => ({
	id: `pool:${pool.name}`,
	group: "Storage pools",
	name: pool.name,
	kind: "Storage pool",
	detail: pool.driver,
	icon: "storage",
	to: "/storage-pools",
	search: { pool: pool.name },
});

const projectEntry = (project: ProjectRow): SearchEntry => ({
	id: `project:${project.name}`,
	group: "Projects",
	name: project.name,
	kind: "Project",
	icon: "project",
	to: "/projects",
	search: { item: project.name },
});

const clusterEntries = async (signal: AbortSignal): Promise<SearchEntry[]> => {
	const info = await readClustering(signal);
	if (!info.clustered) return [];
	const members = await readMembers(signal);
	return members.map((member: MemberRow) => ({
		id: `member:${member.server_name}`,
		group: "Cluster members",
		name: member.server_name,
		kind: "Cluster member",
		detail: member.status,
		icon: "server",
		to: "/cluster",
	}));
};

export async function loadSearchEntries(
	scope: ResourceScope,
	signal: AbortSignal,
): Promise<{ entries: SearchEntry[]; failed: boolean }> {
	const query = scopedQuery(scope);
	const results = await Promise.allSettled([
		list<InstanceRow>(`/1.0/instances?${query}`, signal),
		readImages(scope, signal),
		readProfiles(scope, signal),
		readNetworks(scope, signal),
		list<NamedRow>(`/1.0/network-acls?${query}`, signal),
		list<NamedRow>(`/1.0/network-address-sets?${query}`, signal),
		list<NamedRow>(`/1.0/network-zones?${query}`, signal),
		list<PoolRow>("/1.0/storage-pools?recursion=1", signal),
		readVolumes(scope, signal),
		readIsos(scope, signal),
		readBuckets(scope, signal),
		list<ProjectRow>("/1.0/projects?recursion=1", signal),
		clusterEntries(signal),
	]);
	const [
		instances,
		images,
		profiles,
		networks,
		acls,
		addressSets,
		zones,
		pools,
		volumes,
		isos,
		buckets,
		projects,
		cluster,
	] = results;
	const entries: SearchEntry[] = [];
	if (instances.status === "fulfilled")
		entries.push(...instances.value.map(instanceEntry));
	if (images.status === "fulfilled")
		entries.push(...images.value.map(imageEntry));
	if (profiles.status === "fulfilled")
		entries.push(...profiles.value.map(profileEntry));
	if (networks.status === "fulfilled")
		entries.push(...networks.value.map(networkEntry));
	if (acls.status === "fulfilled")
		entries.push(
			...namedEntries(
				acls.value,
				"acl",
				"ACLs",
				"ACL",
				"/networks/acls",
				"acl",
			),
		);
	if (addressSets.status === "fulfilled")
		entries.push(
			...namedEntries(
				addressSets.value,
				"addressSets",
				"Address sets",
				"Address set",
				"/networks/address-sets",
				"addressSets",
			),
		);
	if (zones.status === "fulfilled")
		entries.push(
			...namedEntries(
				zones.value,
				"zones",
				"Zones",
				"Zone",
				"/networks/zones",
				"zones",
			),
		);
	if (pools.status === "fulfilled") entries.push(...pools.value.map(poolEntry));
	if (volumes.status === "fulfilled")
		entries.push(
			...volumes.value
				.filter((volume) => volume.type !== "image")
				.map((volume) =>
					volumeEntry(
						volume,
						"Volumes",
						"Volume",
						"/storage/volumes",
						"volumes",
					),
				),
		);
	if (isos.status === "fulfilled")
		entries.push(
			...isos.value.map((iso) =>
				volumeEntry(iso, "ISOs", "ISO", "/storage/isos", "disc"),
			),
		);
	if (buckets.status === "fulfilled")
		entries.push(...buckets.value.map(bucketEntry));
	if (projects.status === "fulfilled")
		entries.push(...projects.value.map(projectEntry));
	if (cluster.status === "fulfilled") entries.push(...cluster.value);
	return {
		entries,
		failed: results.every((result) => result.status === "rejected"),
	};
}

const fold = (value: string) =>
	value
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/œ/gi, "oe")
		.toLowerCase();

/** The name shown for an entry, translated for the fixed pages only. */
const shownName = (entry: SearchEntry) =>
	entry.kind === "Page" ? translate(entry.name) : entry.name;

const matches = (entry: SearchEntry, term: string) => {
	const needle = fold(term);
	const names =
		entry.kind === "Page" ? [entry.name, translate(entry.name)] : [entry.name];
	return [
		...names,
		translate(entry.kind),
		translate(entry.group),
		...(entry.terms ?? []),
	].some((value) => fold(value).includes(needle));
};

/** Keeps the group order the entries were built in, sorted by name inside each group. */
export function filterGroups(
	entries: SearchEntry[],
	query: string,
	limit = 8,
): SearchGroup[] {
	const term = query.trim();
	if (!term) return [];
	const groups = new Map<string, SearchEntry[]>();
	for (const entry of entries) {
		if (!matches(entry, term)) continue;
		const items = groups.get(entry.group);
		if (items) items.push(entry);
		else groups.set(entry.group, [entry]);
	}
	return [...groups].map(([label, items]) => ({
		label,
		items: items
			.sort((a, b) =>
				shownName(a).localeCompare(shownName(b), undefined, {
					numeric: true,
					sensitivity: "base",
				}),
			)
			.slice(0, limit)
			.map((entry) => ({ ...entry, name: shownName(entry) })),
	}));
}

const recentKey = "search-recent";
const recentLimit = 5;

const isStoredEntry = (value: unknown): value is SearchEntry => {
	if (!value || typeof value !== "object") return false;
	const item = value as Record<string, unknown>;
	return (
		typeof item.id === "string" &&
		typeof item.group === "string" &&
		typeof item.name === "string" &&
		typeof item.kind === "string" &&
		typeof item.icon === "string" &&
		typeof item.to === "string" &&
		(item.detail === undefined || typeof item.detail === "string") &&
		(item.params === undefined ||
			(typeof item.params === "object" && item.params !== null)) &&
		(item.search === undefined ||
			(typeof item.search === "object" && item.search !== null))
	);
};

export function readRecent(): SearchEntry[] {
	const raw = getPreference(recentKey);
	if (!raw) return [];
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed
			.filter(isStoredEntry)
			.slice(0, recentLimit)
			.map((entry) => ({ ...entry, name: shownName(entry) }));
	} catch {
		return [];
	}
}

export function rememberRecent(entry: SearchEntry): void {
	const { terms: _terms, ...stored } = entry;
	const next = [
		stored,
		...readRecent().filter((item) => item.id !== entry.id),
	].slice(0, recentLimit);
	setPreference(recentKey, JSON.stringify(next));
}
