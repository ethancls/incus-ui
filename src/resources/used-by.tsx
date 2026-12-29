// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { type ComponentType, useState } from "react";
import { useT } from "@/i18n";
import { Drawer, Glyph } from "@/layout/controls";
import {
	AclIcon,
	AddressSetsIcon,
	BucketsIcon,
	ClusterIcon,
	ImagesIcon,
	InstancesIcon,
	IntegrationsIcon,
	NetworksIcon,
	ProfilesIcon,
	ProjectIcon,
	SearchIcon,
	ServerIcon,
	StorageIcon,
	VolumesIcon,
	ZonesIcon,
} from "@/layout/icons";

type Icon = ComponentType<{ className?: string }>;

type Kind =
	| "instances"
	| "images"
	| "profiles"
	| "networks"
	| "acls"
	| "address-sets"
	| "zones"
	| "integrations"
	| "storage-pools"
	| "volumes"
	| "buckets"
	| "projects"
	| "cluster"
	| "other";

interface KindInfo {
	key: Kind;
	label: string;
	icon: Icon;
}

const kinds: readonly KindInfo[] = [
	{ key: "instances", label: "Instances", icon: InstancesIcon },
	{ key: "images", label: "Images", icon: ImagesIcon },
	{ key: "profiles", label: "Profiles", icon: ProfilesIcon },
	{ key: "networks", label: "Networks", icon: NetworksIcon },
	{ key: "acls", label: "ACLs", icon: AclIcon },
	{
		key: "address-sets",
		label: "Address sets",
		icon: AddressSetsIcon,
	},
	{ key: "zones", label: "Zones", icon: ZonesIcon },
	{ key: "integrations", label: "Integrations", icon: IntegrationsIcon },
	{
		key: "storage-pools",
		label: "Storage pools",
		icon: StorageIcon,
	},
	{ key: "volumes", label: "Volumes", icon: VolumesIcon },
	{ key: "buckets", label: "Buckets", icon: BucketsIcon },
	{ key: "projects", label: "Projects", icon: ProjectIcon },
	{ key: "cluster", label: "Cluster members", icon: ClusterIcon },
	{ key: "other", label: "Other", icon: ServerIcon },
];

interface Entry {
	path: string;
	kind: Kind;
	name: string;
	title?: string;
	page?: string;
	search?: Record<string, string>;
	instance?: { project: string; name: string };
}

export interface UsedByGroup {
	key: Kind;
	label: string;
	icon: Icon;
	entries: Entry[];
}

const decode = (value: string) => {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
};

const FINGERPRINT = /^[0-9a-f]{64}$/i;

const shortFingerprint = (value: string) =>
	FINGERPRINT.test(value) ? value.slice(0, 12) : value;

function parse(path: string): Entry {
	try {
		const url = new URL(path, "http://incus");
		const project = url.searchParams.get("project") || "default";
		const segments = url.pathname.split("/").filter(Boolean).map(decode);
		if (/^1\.\d+$/.test(segments[0] ?? "")) segments.shift();
		const [kind = "", name = "", ...rest] = segments;
		switch (kind) {
			case "instances":
				if (name) {
					const snapshot = rest[0] === "snapshots" ? rest[1] : undefined;
					return {
						path,
						kind: "instances",
						name: snapshot ? `${name} / ${snapshot}` : name,
						instance: { project, name },
					};
				}
				break;
			case "images":
				if (name)
					return {
						path,
						kind: "images",
						name: shortFingerprint(name),
						title: name,
						page: "images",
						search: { image: name },
					};
				break;
			case "profiles":
				if (name)
					return {
						path,
						kind: "profiles",
						name,
						page: "profiles",
						search: { item: `${project}///${name}` },
					};
				break;
			case "networks":
				if (name)
					return {
						path,
						kind: "networks",
						name,
						page: "networks",
						search: { network: name },
					};
				break;
			case "network-acls":
				if (name)
					return {
						path,
						kind: "acls",
						name,
						page: "networks/acls",
						search: { item: `${project}/${name}` },
					};
				break;
			case "network-address-sets":
				if (name)
					return {
						path,
						kind: "address-sets",
						name,
						page: "networks/address-sets",
						search: { item: `${project}/${name}` },
					};
				break;
			case "network-zones":
				if (name)
					return {
						path,
						kind: "zones",
						name,
						page: "networks/zones",
						search: { item: `${project}/${name}` },
					};
				break;
			case "network-integrations":
				if (name)
					return {
						path,
						kind: "integrations",
						name,
						page: "networks/integrations",
						search: { item: name },
					};
				break;
			case "storage-pools":
				if (name) {
					if (rest[0] === "volumes" && rest[1] && rest[2]) {
						const volume = rest.slice(2).join("/");
						const fingerprint = FINGERPRINT.test(volume);
						return {
							path,
							kind: "volumes",
							name: fingerprint ? volume.slice(0, 12) : volume,
							title: fingerprint ? volume : undefined,
							page: "storage/volumes",
							search: {
								item: `${project}/${name}/${rest[1]}/${volume}`,
							},
						};
					}
					if (rest[0] === "buckets" && rest[1])
						return {
							path,
							kind: "buckets",
							name: rest[1],
							page: "storage/buckets",
							search: { item: `${project}/${name}//${rest[1]}` },
						};
					return {
						path,
						kind: "storage-pools",
						name,
						page: "storage-pools",
						search: { pool: name },
					};
				}
				break;
			case "projects":
				if (name)
					return {
						path,
						kind: "projects",
						name,
						page: "projects",
						search: { item: name },
					};
				break;
			case "cluster":
				if (name === "members" && rest[0])
					return {
						path,
						kind: "cluster",
						name: rest[0],
						page: "cluster",
					};
				break;
		}
		return {
			path,
			kind: "other",
			name: segments.join("/") || path.replace(/^\/1\.\d+\//, ""),
		};
	} catch {
		return { path, kind: "other", name: path.replace(/^\/1\.\d+\//, "") };
	}
}

const keyOf = (entry: Entry) =>
	[
		entry.kind,
		entry.name,
		entry.instance
			? `${entry.instance.project}/${entry.instance.name}`
			: `${entry.page ?? ""}:${JSON.stringify(entry.search ?? {})}`,
	].join("|");

export function parseUsedBy(
	paths: readonly string[] | null | undefined,
): UsedByGroup[] {
	const seen = new Set<string>();
	const grouped = new Map<Kind, Entry[]>();
	for (const path of paths ?? []) {
		if (!path) continue;
		const entry = parse(path);
		const key = keyOf(entry);
		if (seen.has(key)) continue;
		seen.add(key);
		const entries = grouped.get(entry.kind) ?? [];
		entries.push(entry);
		grouped.set(entry.kind, entries);
	}
	return kinds
		.filter(({ key }) => grouped.has(key))
		.map((info) => ({
			key: info.key,
			label: info.label,
			icon: info.icon,
			entries: (grouped.get(info.key) ?? []).sort((a, b) =>
				a.name.localeCompare(b.name, undefined, { numeric: true }),
			),
		}));
}

function EntryName({ entry }: { entry: Entry }) {
	return (
		<span className="min-w-0 break-all" title={entry.title}>
			{entry.name}
		</span>
	);
}

function EntryLink({
	entry,
	onNavigate,
}: {
	entry: Entry;
	onNavigate?: () => void;
}) {
	if (entry.instance)
		return (
			<Link
				to="/instances/$project/$name"
				params={entry.instance}
				title={entry.title}
				className="used-link"
				onClick={onNavigate}
			>
				<EntryName entry={entry} />
				<Glyph name="open" />
			</Link>
		);
	if (entry.page)
		return (
			<Link
				to="/$"
				params={{ _splat: entry.page }}
				search={(entry.search ?? {}) as never}
				title={entry.title}
				className="used-link"
				onClick={onNavigate}
			>
				<EntryName entry={entry} />
				<Glyph name="open" />
			</Link>
		);
	return (
		<span className="used-link">
			<EntryName entry={entry} />
		</span>
	);
}

/** Incus used_by entries grouped by object type, each entry linking to its page. */
export function UsedByList({
	paths,
	onNavigate,
}: {
	paths: readonly string[] | null | undefined;
	onNavigate?: () => void;
}) {
	const t = useT();
	const groups = parseUsedBy(paths);
	if (!groups.length) return null;
	return (
		<div className="space-y-4">
			{groups.map(({ key, label, icon: Icon, entries }) => (
				<section key={key} aria-label={t(label)}>
					<h4 className="flex items-center gap-2 text-[13px] text-muted-foreground">
						<Icon className="size-4 shrink-0" />
						<span>{t(label)}</span>
						<span className="tabular-nums">{entries.length}</span>
					</h4>
					<ul className="mt-1 pl-6">
						{entries.map((entry) => (
							<li key={entry.path}>
								<EntryLink entry={entry} onNavigate={onNavigate} />
							</li>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}

/** The Used by section of a detail panel. */
export function UsedBy({
	paths,
}: {
	paths: readonly string[] | null | undefined;
}) {
	const t = useT();
	if (!parseUsedBy(paths).length) return null;
	return (
		<div>
			<h3 className="text-[13px] text-muted-foreground">{t("Used by")}</h3>
			<div className="mt-3">
				<UsedByList paths={paths} />
			</div>
		</div>
	);
}

/** A table count with a magnifier that opens the grouped list in a drawer. */
export function UsedByCell({
	paths,
	label,
}: {
	paths: readonly string[] | null | undefined;
	label?: string;
}) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const count = parseUsedBy(paths).reduce(
		(total, group) => total + group.entries.length,
		0,
	);
	if (!count) return <span className="text-muted-foreground">{t("None")}</span>;
	return (
		<>
			<span className="inline-flex items-center gap-1">
				<span className="tabular-nums">{count}</span>
				<button
					type="button"
					aria-label={
						label ? t("Used by {label}", { label: label }) : t("Used by")
					}
					className="icon-button pointer-coarse:size-11"
					onClick={() => setOpen(true)}
				>
					<SearchIcon className="size-4" />
				</button>
			</span>
			{open && (
				<Drawer title={t("Used by")} open onClose={() => setOpen(false)}>
					{label && (
						<p className="mb-4 text-[13px] break-all text-muted-foreground">
							{label}
						</p>
					)}
					<UsedByList paths={paths} onNavigate={() => setOpen(false)} />
				</Drawer>
			)}
		</>
	);
}
