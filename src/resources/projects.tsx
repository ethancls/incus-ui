// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { RenameNote } from "@/access/rename-note";
import { type AccessEntry, sortAccess } from "@/access/roles";
import { useCan } from "@/auth/rights";
import { formatNumber, translate, useT } from "@/i18n";
import { list } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import type { Config } from "./editing/api.ts";
import { destroy } from "./editing/api.ts";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import { Failure, Lines, ListTab } from "./editing/ui.tsx";
import { builtIn, inUse } from "./kept.ts";
import { Rename } from "./rename.tsx";
import { ResourcePage } from "./resource-page.tsx";
import { UsedByCell } from "./used-by.tsx";

interface Project {
	name: string;
	description: string;
	config: Config | null;
	used_by: string[] | null;
}

interface Resource {
	limit: number;
	usage: number;
}

const readProjects = (_scope: ResourceScope, signal: AbortSignal) =>
	list<Project>("/1.0/projects?recursion=1", signal);

const columns: Column<Project>[] = [
	{ key: "name", label: "Name", value: (project) => project.name },
	{
		key: "description",
		label: "Description",
		clip: true,
		card: "line",
		value: (project) => project.description || undefined,
		cell: (project) => (
			<span className="text-muted-foreground">
				{project.description || translate("None")}
			</span>
		),
	},
	{
		key: "used",
		label: "Used by",
		value: (project) => project.used_by?.length ?? 0,
		align: "right",
		cell: (project) => (
			<UsedByCell paths={project.used_by} label={project.name} />
		),
	},
];

const sizes = new Set(["memory", "disk"]);
const resourceNames: Record<string, string> = {
	containers: "Containers",
	cpu: "Processor",
	disk: "Disk",
	instances: "Instances",
	memory: "Memory",
	networks: "Networks",
	processes: "Processes",
	"virtual-machines": "Virtual machines",
};
const label = (name: string) =>
	resourceNames[name] ??
	name.charAt(0).toUpperCase() + name.slice(1).replace(/[-_]/g, " ");

function State({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(
		url,
		async (signal) =>
			(
				await request<{ resources?: Record<string, Resource> | null }>(url, {
					signal,
				})
			).metadata.resources ?? {},
		10_000,
	);
	const rows = Object.entries(data ?? {}).map(([name, value]) => ({
		name,
		...value,
	}));
	const shown = (name: string, value: number) =>
		sizes.has(name) ? formatBytes(value) : formatNumber(value);
	const cols: Column<(typeof rows)[number]>[] = [
		{ key: "name", label: "Resource", value: (row) => t(label(row.name)) },
		{
			key: "usage",
			label: "Used",
			value: (row) => row.usage,
			cell: (row) => (
				<span className="tabular-nums">{shown(row.name, row.usage)}</span>
			),
			align: "right",
		},
		{
			key: "limit",
			label: "Limit",
			value: (row) => row.limit,
			cell: (row) => (
				<span className="tabular-nums">
					{row.limit < 0 ? t("Unlimited") : shown(row.name, row.limit)}
				</span>
			),
			align: "right",
		},
	];
	return (
		<>
			{error && <Failure>{error}</Failure>}
			{!data && !error && <Lines />}
			{data && (
				<div className="overflow-x-auto">
					<table aria-label={t("Project usage")} className="data-table">
						<thead>
							<tr>
								{cols.map(({ key, label: name, align }) => (
									<th key={key} scope="col" data-align={align}>
										{name}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{rows.map((row) => (
								<tr key={row.name}>
									{cols.map(({ key, cell, value, align }) => (
										<td key={key} data-align={align}>
											{cell ? cell(row) : value?.(row)}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</>
	);
}

const accessColumns: Column<AccessEntry>[] = [
	{
		key: "identifier",
		label: "Identifier",
		value: (entry) => entry.identifier,
		cell: (entry) => <Copy mono value={entry.identifier} />,
	},
	{
		key: "provider",
		label: "Provider",
		value: (entry) => entry.provider,
		card: "line",
	},
	{
		key: "role",
		label: "Role",
		value: (entry) => entry.role,
		card: "side",
	},
];

function Access({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(url, async (signal) =>
		sortAccess(await list<AccessEntry>(url, signal)),
	);
	return (
		<ListTab
			label={t("Access")}
			rows={data}
			error={error}
			columns={accessColumns}
			rowKey={(entry) => `${entry.provider}/${entry.identifier}`}
		/>
	);
}

export function ProjectsPage() {
	const t = useT();
	const can = useCan();
	const keys = useKeys("project");
	return (
		<ResourcePage<Project>
			title={t("Projects")}
			kind="project"
			projectOf={(project) => project.name}
			empty={{
				title: t("No project yet"),
				help: t("A project keeps instances and their resources apart."),
			}}
			read={readProjects}
			columns={columns}
			rowKey={(project) => project.name}
			rowLabel={(project) => project.name}
			full
			creates="project"
			details={() => []}
			usedBy={(project) => project.used_by}
			remove={(project) =>
				destroy(`/1.0/projects/${encodeURIComponent(project.name)}`)
			}
			// Every project has a default profile, which goes with it.
			blocked={({ name, used_by }) =>
				builtIn(name) ??
				inUse(
					used_by?.filter((item) => !item.startsWith("/1.0/profiles/default")),
				)
			}
			editor={(project, { refresh, open }) => {
				const { name } = project;
				const url = `/1.0/projects/${encodeURIComponent(name)}`;
				return (
					<div className="space-y-5">
						{name !== "default" && (
							<Rename
								url={url}
								name={name}
								note={<RenameNote project={name} />}
								done={(next) => {
									refresh();
									open(next);
								}}
							/>
						)}
						<Tabs
							tabs={[
								{
									label: "Configuration",
									content: (
										<Definition<Project>
											url={url}
											partial
											writable={["description", "config"]}
											keys={keys}
										/>
									),
								},
								{
									label: "State",
									content: <State url={`${url}/state`} />,
								},
								can("project.edit", name) && {
									label: "Access",
									content: <Access url={`${url}/access`} />,
								},
							]}
						/>
					</div>
				);
			}}
		/>
	);
}
