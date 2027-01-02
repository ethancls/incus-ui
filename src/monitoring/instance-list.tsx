// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useCan } from "@/auth/rights";
import { useClustered } from "@/cluster/api";
import { locationColumn } from "@/cluster/location";
import { CreateLink } from "@/create/link";
import { statusLabel, useT } from "@/i18n";
import { instancePath, run } from "@/instance/api";
import { Blocked } from "@/layout/blocked";
import { ConfirmDialog, Copy, Glyph, Hint } from "@/layout/controls";
import { useOnCreated } from "@/layout/created";
import { type Column, DataTable, Ring, SearchField } from "@/layout/data-table";
import {
	ContainersIcon,
	DeleteIcon,
	InstancesIcon,
	MachineIcon,
	RestartIcon,
	SearchIcon,
	StartIcon,
	StopIcon,
} from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { usePreference } from "@/layout/preferences";
import { SelectionAction, SelectionBar } from "@/layout/selection-bar";
import { notifyFailures } from "@/layout/toast";
import { useProjectScope } from "../../shared/state/src/index.ts";
import {
	type Instance,
	type InstanceAction,
	isInternalInstance,
} from "./api.ts";
import { formatBytes } from "./format.ts";
import {
	powerActionsFor,
	progress,
	QuickActions,
	useInstanceActions,
} from "./instance-actions.tsx";
import { instanceKey, isFrozen, isRunning, useMonitor } from "./monitor.ts";
import {
	Empty,
	LoadError,
	RefreshButton,
	Status,
	statusTone,
	Tag,
} from "./panels.tsx";
import { ProjectActions } from "./project-actions.tsx";

type Filter = "all" | "running" | "frozen" | "stopped" | "internal";
const filters: { key: Filter; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "running", label: "Running" },
	{ key: "frozen", label: "Frozen" },
	{ key: "stopped", label: "Stopped" },
	{ key: "internal", label: "Internal" },
];

function address(instance: Instance): string | undefined {
	for (const device of Object.values(instance.state?.network ?? {})) {
		if (device.type === "loopback") continue;
		const match = device.addresses.find(
			(item) => item.family === "inet" && item.scope === "global",
		);
		if (match) return match.address;
	}
}

const image = ({ config }: Instance) =>
	[config?.["image.os"], config?.["image.release"]].filter(Boolean).join(" ") ||
	// An application image has no system, only a name such as prom/prometheus.
	config?.["image.id"] ||
	config?.["image.description"] ||
	undefined;

/** Values of one device option, such as the pool of every disk. */
const deviceValues = (instance: Instance, type: string, options: string[]) => [
	...new Set(
		Object.values(instance.expanded_devices ?? {})
			.filter((device) => device.type === type)
			.flatMap((device) => {
				const option = options.find((name) => device[name]);
				return option ? (device[option] ?? []) : [];
			}),
	),
];
const networks = (instance: Instance) =>
	deviceValues(instance, "nic", ["network", "parent"]);
const pools = (instance: Instance) => deviceValues(instance, "disk", ["pool"]);

/** Opens one item on another page, for example an image by its fingerprint. */
function ItemLink({
	page,
	search,
	children,
}: {
	page: string;
	search: Record<string, string>;
	children: ReactNode;
}) {
	return (
		<Link
			to={`/${page}` as never}
			search={search as never}
			className="item-link"
		>
			{children}
			<Glyph name="open" />
		</Link>
	);
}

function DeviceLinks({
	page,
	option,
	names,
}: {
	page: string;
	option: string;
	names: string[];
}) {
	const t = useT();
	if (!names.length) return t("None");
	return (
		<span className="flex gap-2">
			{names.map((name) => (
				<ItemLink key={name} page={page} search={{ [option]: name }}>
					{name}
				</ItemLink>
			))}
		</span>
	);
}

function Actions({
	instance,
	pending,
	onAction,
}: {
	instance: Instance;
	pending?: InstanceAction;
	onAction(action: InstanceAction): void;
}) {
	const t = useT();
	const powers = useCan()("instance.state", instance.project, instance.name);
	return (
		<div className="flex items-center justify-end">
			{(powers ? powerActionsFor(instance) : []).map(
				({ action, label, icon: Icon }) => (
					<Hint key={action} text={label}>
						<button
							type="button"
							className="icon-button pointer-coarse:size-11"
							disabled={!!pending}
							aria-label={t("{label} {name}", {
								label: t(label),
								name: instance.name,
							})}
							onClick={() => onAction(action)}
						>
							<Icon className="size-4" />
						</button>
					</Hint>
				),
			)}
			<QuickActions instance={instance} pending={pending} onAction={onAction} />
		</div>
	);
}

const titles = {
	all: "Instances",
	container: "Containers",
	"virtual-machine": "Virtual machines",
};
const bulkActions = [
	["start", "Start", StartIcon],
	["unfreeze", "Resume", StartIcon],
	["restart", "Restart", RestartIcon],
	["stop", "Stop", StopIcon],
] as const;

export function InstanceList({ type }: { type?: Instance["type"] }) {
	const t = useT();
	const { instances: loaded, history, error, refresh } = useMonitor();
	const { scope } = useProjectScope();
	const clustered = useClustered();
	const can = useCan();
	const powers = ({ project }: Instance) => can("instance.state", project);
	useOnCreated(refresh);
	const [filter, setFilter] = usePreference<Filter>("instances.state", "all", [
		"all",
		"running",
		"frozen",
		"stopped",
		"internal",
	]);
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const { pending, act, confirmation } = useInstanceActions(refresh);
	const [removing, setRemoving] = useState<Instance[]>();
	const instances = loaded?.filter((item) => !type || item.type === type);
	const usage = history.at(-1)?.usage ?? {};
	const usageOf = (instance: Instance) => usage[instanceKey(instance)];
	const term = search.trim().toLowerCase();
	const matches = (instance: Instance, key: Filter) =>
		key === "internal"
			? isInternalInstance(instance)
			: !isInternalInstance(instance) &&
				(key === "all" ||
					(key === "running"
						? isRunning(instance)
						: key === "frozen"
							? isFrozen(instance)
							: !isRunning(instance) && !isFrozen(instance)));
	const rows =
		instances?.filter(
			(instance) =>
				matches(instance, filter) &&
				[
					instance.name,
					instance.project,
					address(instance),
					image(instance),
					...networks(instance),
					...pools(instance),
				]
					.join(" ")
					.toLowerCase()
					.includes(term),
		) ?? [];
	// Hidden rows are never part of a bulk action.
	const chosen = rows.filter((row) => selected.has(instanceKey(row)));
	const showProject = new Set(instances?.map((item) => item.project)).size > 1;

	const destroy = async (targets: Instance[]) => {
		const failures: { name: string; cause: unknown }[] = [];
		// One at a time: Incus may refuse one, and the others still go.
		for (const instance of targets) {
			const key = instanceKey(instance);
			try {
				await run(instancePath(instance), { method: "DELETE" });
				setSelected((current) => {
					const next = new Set(current);
					next.delete(key);
					return next;
				});
			} catch (cause) {
				failures.push({ name: instance.name, cause });
			}
		}
		notifyFailures(
			"Could not delete {name}",
			"Could not delete {length} instances",
			failures,
		);
		refresh();
	};
	const eligible = (action: InstanceAction) =>
		chosen.filter(
			(row) =>
				!pending[instanceKey(row)] &&
				powers(row) &&
				powerActionsFor(row).some((item) => item.action === action),
		);

	const columns: Column<Instance>[] = [
		{
			key: "name",
			label: "Name",
			value: ({ name }) => name,
			cell: (instance) => {
				const container = instance.type === "container";
				const Icon = container ? ContainersIcon : MachineIcon;
				const kind = container ? t("Container") : t("Virtual machine");
				return (
					<span className="flex items-center gap-3" title={kind}>
						<Icon
							className={`size-4 shrink-0 transition-colors duration-300 ${statusTone(instance.status)}`}
						/>
						<span className="sr-only">{kind}</span>
						<Link
							to="/instances/$project/$name"
							params={{ project: instance.project, name: instance.name }}
							className="item-link"
						>
							{instance.name}
							<Glyph name="open" />
						</Link>
						{showProject && (
							<span className="text-muted-foreground">{instance.project}</span>
						)}
						{isInternalInstance(instance) && <Tag>{t("Internal")}</Tag>}
						{instance.ephemeral && <Tag>{t("Ephemeral")}</Tag>}
					</span>
				);
			},
		},
		{
			key: "state",
			label: "State",
			card: "side",
			brief: (instance) => {
				const working = pending[instanceKey(instance)];
				return (
					<Status pill status={instance.status} busy={!!working}>
						{working && statusLabel(progress[working])}
					</Status>
				);
			},
			value: ({ status }) => status,
			cell: (instance) => {
				const working = pending[instanceKey(instance)];
				return (
					<Status status={instance.status} busy={!!working}>
						{working && statusLabel(progress[working])}
					</Status>
				);
			},
		},
		...(clustered ? [locationColumn<Instance>()] : []),
		{
			key: "address",
			label: "Address",
			card: "line",
			value: address,
			cell: (instance) => {
				const ip = address(instance);
				return ip ? <Copy mono value={ip} /> : t("None");
			},
		},
		{
			key: "image",
			label: "Image",
			priority: 2,
			card: "line",
			brief: image,
			value: image,
			cell: (instance) => {
				const name = image(instance);
				const fingerprint = instance.config?.["volatile.base_image"];
				return name && fingerprint ? (
					<ItemLink page="images" search={{ image: fingerprint }}>
						{name}
					</ItemLink>
				) : (
					(name ?? t("None"))
				);
			},
		},
		{
			key: "network",
			label: "Network",
			priority: 3,
			card: "line",
			brief: (instance) => networks(instance).join(", "),
			value: (instance) => networks(instance).join(" ") || undefined,
			cell: (instance) => (
				<DeviceLinks
					page="networks"
					option="network"
					names={networks(instance)}
				/>
			),
		},
		{
			key: "pool",
			label: t("Storage pool"),
			priority: 3,
			value: (instance) => pools(instance).join(" ") || undefined,
			cell: (instance) => (
				<DeviceLinks
					page="storage-pools"
					option="pool"
					names={pools(instance)}
				/>
			),
		},
		{
			key: "cpu",
			label: "Processor",
			priority: 2,
			value: (instance) => usageOf(instance)?.cpuLoad,
			cell: (instance) => (
				<Ring
					label={t("Processor")}
					color="var(--primary)"
					value={isRunning(instance) ? usageOf(instance)?.cpuLoad : 0}
					warming
				/>
			),
		},
		{
			key: "memory",
			label: "Memory",
			priority: 2,
			value: (instance) => usageOf(instance)?.memoryLoad,
			cell: (instance) => (
				<Hint
					text={t("Memory, {memory}", {
						memory: formatBytes(usageOf(instance)?.memory),
					})}
				>
					<Ring
						label={t("Memory")}
						color="var(--series-2)"
						value={isRunning(instance) ? usageOf(instance)?.memoryLoad : 0}
						warming={history.length < 2}
					/>
				</Hint>
			),
		},
	];

	return (
		<>
			<PageHeader title={titles[type ?? "all"]}>
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				{error && (
					<LoadError message={error} stale={!!instances} onRetry={refresh} />
				)}
				<div className="list-toolbar flex min-h-9 flex-wrap items-center justify-between gap-3">
					{chosen.length > 0 && (
						<SelectionBar
							count={chosen.length}
							onClear={() => setSelected(new Set())}
						>
							{bulkActions
								.filter(
									([action]) => action !== "unfreeze" || chosen.some(isFrozen),
								)
								.map(([action, label, Icon]) => (
									<SelectionAction
										key={action}
										label={label}
										icon={Icon}
										disabled={!eligible(action).length}
										onClick={() => act(eligible(action), action)}
									/>
								))}
							{chosen.some(({ project }) => !can("instance.edit", project)) ? (
								<Blocked reason={t("Your role only lets you view it")}>
									<DeleteIcon className="size-4" />
									<span>{t("Delete")}</span>
								</Blocked>
							) : chosen.some((row) => isRunning(row) || isFrozen(row)) ? (
								<Blocked reason={t("Stop the running instances first.")}>
									<DeleteIcon className="size-4" />
									<span>{t("Delete")}</span>
								</Blocked>
							) : (
								<SelectionAction
									label="Delete"
									icon={DeleteIcon}
									danger
									disabled={chosen.some((row) => pending[instanceKey(row)])}
									onClick={() => setRemoving(chosen)}
								/>
							)}
						</SelectionBar>
					)}
					<div className="gives-way contents">
						<fieldset className="tabs enter min-w-0">
							<legend className="sr-only">{t("Filter by state")}</legend>
							{filters
								.filter(
									({ key }) =>
										key !== "frozen" ||
										filter === key ||
										instances?.some((item) => matches(item, key)),
								)
								.map(({ key, label }) => (
									<button
										key={key}
										type="button"
										aria-pressed={filter === key}
										onClick={() => setFilter(key)}
										className={`tab ${filter === key ? "active" : ""}`}
									>
										{t(label)}
										<span className="ml-1.5 text-muted-foreground tabular-nums">
											{instances?.filter((item) => matches(item, key)).length}
										</span>
									</button>
								))}
						</fieldset>
					</div>
					<div className="flex w-full items-center gap-2 sm:w-auto">
						<div className="gives-way contents">
							{!type &&
								!scope.allProjects &&
								scope.project &&
								can("instance.state", scope.project) && (
									<ProjectActions
										project={scope.project}
										ephemeral={
											!!loaded?.some(
												(item) =>
													item.ephemeral && (isRunning(item) || isFrozen(item)),
											)
										}
										onDone={refresh}
									/>
								)}
							<CreateLink kind="instance" type={type} />
						</div>
						<SearchField
							label={t("Search instances")}
							value={search}
							onChange={setSearch}
						/>
					</div>
				</div>
				{confirmation}
				{removing && (
					<ConfirmDialog
						title={
							removing.length === 1
								? t("Delete {name}?", { name: removing[0]?.name ?? "" })
								: t("Delete {length} instances?", { length: removing.length })
						}
						onClose={() => setRemoving(undefined)}
						onConfirm={() => destroy(removing)}
					>
						{removing.length > 1 && (
							<ul className="max-h-40 overflow-y-auto break-all">
								{removing.map((instance) => (
									<li key={instanceKey(instance)}>
										{instance.name}
										{showProject && (
											<span className="ml-2 text-muted-foreground">
												{instance.project}
											</span>
										)}
									</li>
								))}
							</ul>
						)}
						<p className="text-muted-foreground">
							{removing.length === 1
								? t("Its disk and snapshots go with it. This cannot be undone.")
								: t(
										"Their disks and snapshots go with them. This cannot be undone.",
									)}
						</p>
					</ConfirmDialog>
				)}
				{(instances || !error) && (
					<DataTable
						reveal
						label={titles[type ?? "all"]}
						loading={!instances}
						empty={
							<Empty
								icon={instances?.length ? SearchIcon : InstancesIcon}
								action={
									!instances?.length &&
									can("instance.create", scope.project) && (
										<Link
											to="/new/$kind"
											params={{ kind: "instance" }}
											className="primary"
										>
											{t("New instance")}
										</Link>
									)
								}
							>
								{instances?.length
									? t("Nothing matches")
									: t("No instances yet")}
							</Empty>
						}
						rows={rows}
						columns={columns}
						rowKey={(instance) => instanceKey(instance)}
						rowLabel={({ name }) => name}
						selected={selected}
						onSelect={instances?.some(powers) ? setSelected : undefined}
						load={(instance) => {
							const current = usageOf(instance);
							return Math.max(current?.cpuLoad ?? 0, current?.memoryLoad ?? 0);
						}}
						actions={(instance) => (
							<Actions
								instance={instance}
								pending={pending[instanceKey(instance)]}
								onAction={(action) => act([instance], action)}
							/>
						)}
					/>
				)}
			</div>
		</>
	);
}
