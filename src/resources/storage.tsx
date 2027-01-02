// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useCan } from "@/auth/rights";
import { kinds as createKinds } from "@/create/kinds";
import { CreateLink } from "@/create/link";
import { type CreateKind, createAction, kindSlug } from "@/create/store";
import { translate, useT } from "@/i18n";
import { ActionMenu, Glyph } from "@/layout/controls";
import { useOnCreated } from "@/layout/created";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import {
	BucketsIcon,
	DiscIcon,
	NewIcon,
	SearchIcon,
	StorageIcon,
	VolumesIcon,
} from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { formatBytes, formatSize, parseSize } from "@/monitoring/format";
import { Empty, LoadError, RefreshButton } from "@/monitoring/panels";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import {
	readBuckets,
	readIsos,
	readStoragePools,
	readVolumes,
	type Volume,
} from "./api.ts";
import { muted, scopedKey } from "./columns.tsx";
import { useResource } from "./use-resource.ts";

type Kind = "pool" | "volume" | "bucket" | "iso";

interface Item {
	kind: Kind;
	id: string;
	name: string;
	/** The pool that holds it; a pool holds itself. */
	pool?: string;
	project?: string;
	space: string;
	bytes?: number;
}

const kinds: Record<
	Kind,
	{
		label: string;
		plural: string;
		icon: typeof StorageIcon;
		page: string;
		param: string;
	}
> = {
	pool: {
		label: "Pool",
		plural: "Pools",
		icon: StorageIcon,
		page: "/storage-pools",
		param: "pool",
	},
	volume: {
		label: "Volume",
		plural: "Volumes",
		icon: VolumesIcon,
		page: "/storage/volumes",
		param: "item",
	},
	bucket: {
		label: "Bucket",
		plural: "Buckets",
		icon: BucketsIcon,
		page: "/storage/buckets",
		param: "item",
	},
	iso: {
		label: "ISO",
		plural: "ISOs",
		icon: DiscIcon,
		page: "/storage/isos",
		param: "item",
	},
};
const order = Object.keys(kinds) as Kind[];

const limit = (config: Record<string, string> | null) => {
	const size = config?.size;
	return { bytes: parseSize(size), space: formatSize(size) };
};

/** Everything that stores data. One kind that cannot be read does not hide the others. */
async function readStorage(
	scope: ResourceScope,
	signal: AbortSignal,
): Promise<Item[]> {
	const volume = (kind: Kind) => (item: Volume) => ({
		kind,
		id: scopedKey(item),
		name: item.name,
		pool: item.pool,
		project: item.project,
		...limit(item.config),
	});
	const results = await Promise.allSettled([
		readStoragePools(scope, signal).then((pools) =>
			pools.map(({ name, space }) => ({
				kind: "pool" as const,
				id: name,
				name,
				pool: name,
				// A pool serves every project.
				project: translate("All projects"),
				bytes: space?.used,
				space: space
					? translate("{used} of {total}", {
							used: formatBytes(space.used),
							total: formatBytes(space.total),
						})
					: "",
			})),
		),
		// Image volumes are listed as images.
		readVolumes(scope, signal).then((items) =>
			items.filter(({ type }) => type !== "image").map(volume("volume")),
		),
		readBuckets(scope, signal).then((items) =>
			items.map((item) => ({
				kind: "bucket" as const,
				id: scopedKey(item),
				name: item.name,
				pool: item.pool,
				project: item.project,
				...limit(item.config),
			})),
		),
		readIsos(scope, signal).then((items) => items.map(volume("iso"))),
	]);
	const failed = results.find((result) => result.status === "rejected");
	if (failed && results.every((result) => result.status === "rejected"))
		throw failed.reason;
	return results.flatMap((result): Item[] =>
		result.status === "fulfilled" ? result.value : [],
	);
}

const columns: Column<Item>[] = [
	{
		key: "name",
		label: "Name",
		value: ({ name }) => name,
		cell: ({ kind, id, name }) => {
			const { icon: Icon, label, page, param } = kinds[kind];
			return (
				<span className="flex items-center gap-3" title={translate(label)}>
					<Icon className="size-4 shrink-0 text-muted-foreground" />
					<Link
						to={page as never}
						search={{ [param]: id } as never}
						className="item-link"
					>
						{name}
						<Glyph name="open" />
					</Link>
				</span>
			);
		},
	},
	{
		key: "type",
		label: "Type",
		card: "side",
		value: ({ kind }) => translate(kinds[kind].label),
	},
	{
		key: "pool",
		label: "Pool",
		card: "line",
		value: ({ pool }) => pool,
		cell: ({ pool }) => muted(pool ?? ""),
	},
	{
		key: "space",
		label: "Space",
		card: "line",
		value: ({ bytes }) => bytes,
		brief: ({ space }) => space,
		cell: ({ space }) => muted(space),
	},
	{
		key: "project",
		label: "Project",
		priority: 2,
		value: ({ project }) => project,
		cell: ({ project }) => muted(project ?? ""),
	},
];

export function StoragePage() {
	const t = useT();
	const { data, error, refresh } = useResource(readStorage);
	const [kind, setKind] = useState<Kind>();
	const [search, setSearch] = useState("");
	useOnCreated(refresh);
	const can = useCan();
	const creatable = order.filter((option) => can(createAction(option)));
	const term = search.trim().toLowerCase();
	const rows = data?.filter(
		(item) =>
			(!kind || item.kind === kind) &&
			[item.name, item.pool, item.project]
				.join(" ")
				.toLowerCase()
				.includes(term),
	);
	return (
		<>
			<PageHeader title="Storage">
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				<div className="flex flex-wrap items-center justify-between gap-3">
					<fieldset className="tabs enter min-w-0">
						<legend className="sr-only">{t("Filter by type")}</legend>
						{[undefined, ...order].map((option) => (
							<button
								key={option ?? "all"}
								type="button"
								aria-pressed={kind === option}
								onClick={() => setKind(option)}
								className={`tab ${kind === option ? "active" : ""}`}
							>
								{t(option ? kinds[option].plural : "All")}
								{data && (
									<span className="ml-1.5 text-muted-foreground tabular-nums">
										{
											data.filter((item) => !option || item.kind === option)
												.length
										}
									</span>
								)}
							</button>
						))}
					</fieldset>
					<div className="flex w-full items-center gap-2 sm:w-auto">
						{kind ? (
							<CreateLink kind={kind} />
						) : (
							creatable.length > 0 && (
								<ActionMenu
									label={t("Create")}
									trigger={
										<button
											type="button"
											className="primary pointer-coarse:h-11"
										>
											<NewIcon className="size-4 shrink-0" />
											<span className="max-sm:hidden">{t("Create")}</span>
											<Glyph name="down" className="size-3.5" />
										</button>
									}
									entries={creatable.map((option) => {
										const {
											kind: target,
											create,
											icon,
										} = createKinds.find(
											(item) => item.kind === (option as CreateKind),
										) ?? {
											kind: option,
											create: option,
											icon: kinds[option].icon,
										};
										return {
											label: create,
											icon,
											link: (
												<Link
													to="/new/$kind"
													params={{ kind: kindSlug[target as CreateKind] }}
												/>
											),
										};
									})}
								/>
							)
						)}
						<SearchField
							label={t("Search {noun}", { noun: t("Storage").toLowerCase() })}
							value={search}
							onChange={setSearch}
						/>
					</div>
				</div>
				{(data || !error) && (
					<DataTable
						label="Storage"
						loading={!data}
						empty={
							<Empty icon={term ? SearchIcon : StorageIcon}>
								<span className="block font-medium text-foreground">
									{term ? t("Nothing matches") : t("Nothing here yet")}
								</span>
							</Empty>
						}
						rows={rows ?? []}
						columns={columns}
						rowKey={({ kind, id }) => `${kind}:${id}`}
						rowLabel={({ name }) => name}
					/>
				)}
			</div>
		</>
	);
}
