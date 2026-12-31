// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { formatNumber, useT } from "@/i18n";
import { formatDate } from "@/instance/api";
import { Failure, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { AddButton, Glyph, Hint, RemoveButton } from "@/layout/controls";
import { type Column, DataTable, Ring } from "@/layout/data-table";
import {
	CertificateIcon,
	DeleteIcon,
	EvacuateIcon,
	RestoreIcon,
} from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { formatBytes } from "@/monitoring/format";
import {
	LoadError,
	RefreshButton,
	Status,
	Unreadable,
} from "@/monitoring/panels";
import { AddMember } from "./add-member.tsx";
import {
	type ClusterConfiguration,
	type MemberUsage,
	readClustering,
	readGroups,
	readInvitations,
	readUsage,
	revokeInvitation,
} from "./api.ts";
import { CertificateDialog } from "./certificate.tsx";
import { EnableClustering } from "./enable.tsx";
import { GroupDialog, Groups, type GroupTarget } from "./groups.tsx";
import {
	EditMember,
	EvacuateMember,
	RemoveMember,
	RestoreMember,
} from "./member-dialogs.tsx";

const dialogs = {
	edit: EditMember,
	evacuate: EvacuateMember,
	restore: RestoreMember,
	remove: RemoveMember,
};

const cpu = ({ loadAverage, threads }: MemberUsage) =>
	loadAverage === undefined || !threads
		? undefined
		: (loadAverage / threads) * 100;
const memory = ({ memory }: MemberUsage) =>
	memory?.total ? (memory.used / memory.total) * 100 : undefined;

export function ClusterPage() {
	const t = useT();
	const clustering = useLoad("clustering", readClustering);
	if (clustering.error)
		return (
			<>
				<PageHeader title={t("Cluster")}>
					<RefreshButton onRefresh={clustering.refresh} />
				</PageHeader>
				<LoadError
					message={clustering.error}
					stale={false}
					onRetry={clustering.refresh}
				/>
				<Unreadable onRetry={clustering.refresh}>
					{t("The cluster could not be read.")}
				</Unreadable>
			</>
		);
	if (!clustering.data)
		return (
			<>
				<PageHeader title={t("Cluster")} />
				<Lines />
			</>
		);
	if (!clustering.data.clustered)
		return (
			<>
				<PageHeader title={t("Cluster")}>
					<RefreshButton onRefresh={clustering.refresh} />
				</PageHeader>
				<div className="grid min-h-[calc(100svh-7.5rem)] place-items-center">
					<EnableClustering
						server={clustering.data}
						onEnabled={clustering.refresh}
					/>
				</div>
			</>
		);
	return <ClusteredPage config={clustering.data.cluster} />;
}

function ClusteredPage({ config }: { config?: ClusterConfiguration }) {
	const t = useT();
	const members = useLoad("members", readUsage, 10000);
	const groups = useLoad("groups", readGroups, 30000);
	const invitations = useLoad("invitations", readInvitations, 10000);
	const params = useSearch({ strict: false }) as { tab?: unknown };
	const navigate = useNavigate();
	const tab = params.tab === "groups" ? "groups" : "members";
	const setTab = (next: "members" | "groups") =>
		void navigate({
			to: ".",
			search: (next === "members" ? {} : { tab: next }) as never,
		});
	const [open, setOpen] = useState<{
		kind: keyof typeof dialogs;
		member: MemberUsage;
	}>();
	const [group, setGroup] = useState<GroupTarget>();
	const [adding, setAdding] = useState(false);
	const [certificate, setCertificate] = useState(false);
	const [failure, setFailure] = useState<string>();
	const refresh = () => {
		members.refresh();
		groups.refresh();
		invitations.refresh();
	};
	const error = members.error ?? groups.error;
	const OpenDialog = open && dialogs[open.kind];

	const columns: Column<MemberUsage>[] = [
		{
			key: "name",
			label: "Name",
			value: (member) => member.server_name,
			cell: (member) => (
				<Hint text={member.url}>
					<button
						type="button"
						className="item-link"
						onClick={() => setOpen({ kind: "edit", member })}
					>
						{member.server_name}
						<Glyph name="open" />
					</button>
				</Hint>
			),
		},
		{
			key: "state",
			label: "State",
			card: "side",
			brief: (member) => <Status pill status={member.status} />,
			value: (member) => member.status,
			cell: (member) => (
				<Hint text={member.message}>
					<span className="w-fit">
						<Status status={member.status} />
					</span>
				</Hint>
			),
		},
		{
			key: "roles",
			label: "Roles",
			priority: 2,
			card: "line",
			value: (member) => member.roles?.join(", ") || undefined,
		},
		{
			key: "groups",
			label: "Groups",
			priority: 2,
			value: (member) => member.groups?.join(", ") || undefined,
		},
		{
			key: "architecture",
			label: "Architecture",
			priority: 2,
			value: (member) => member.architecture,
		},
		{
			key: "instances",
			label: "Instances",
			priority: 2,
			value: (member) => member.instances,
			align: "right",
		},
		{
			key: "load",
			label: "Load",
			value: (member) => member.loadAverage,
			cell: (member) => (
				<span className="flex items-center gap-2 tabular-nums">
					<Ring label={t("Load")} color="var(--primary)" value={cpu(member)} />
					{member.loadAverage !== undefined && (
						<span className="text-muted-foreground">
							{formatNumber(member.loadAverage, {
								minimumFractionDigits: 2,
								maximumFractionDigits: 2,
							})}
						</span>
					)}
				</span>
			),
		},
		{
			key: "memory",
			label: "Memory",
			value: memory,
			cell: (member) => (
				<span className="flex items-center gap-2 tabular-nums">
					<Ring
						label={t("Memory")}
						color="var(--series-2)"
						value={memory(member)}
					/>
					{member.memory && (
						<span className="text-muted-foreground">
							{formatBytes(member.memory.used)}
						</span>
					)}
				</span>
			),
		},
	];

	return (
		<>
			<PageHeader title={t("Cluster")}>
				<IconAction
					label={t("Replace certificate")}
					icon={CertificateIcon}
					onClick={() => setCertificate(true)}
				/>
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				{error && (
					<LoadError message={error} stale={!!members.data} onRetry={refresh} />
				)}
				{failure && <Failure>{failure}</Failure>}
				{config && (
					<section>
						<h2 className="mb-1 text-sm font-medium">{t("Configuration")}</h2>
						<dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
							<div className="min-w-0">
								<dt className="text-[13px] text-muted-foreground">
									{t("Server")}
								</dt>
								<dd className="mt-1 break-words">
									{config.server_name || t("None")}
								</dd>
							</div>
							<div className="min-w-0">
								<dt className="text-[13px] text-muted-foreground">
									{t("Enabled")}
								</dt>
								<dd className="mt-1">{config.enabled ? t("Yes") : t("No")}</dd>
							</div>
							<div className="min-w-0">
								<dt className="text-[13px] text-muted-foreground">
									{t("Member configuration")}
								</dt>
								<dd className="mt-1 break-words">
									{config.member_config?.length ? (
										<ul className="space-y-1">
											{config.member_config.map((entry) => (
												<li
													key={`${entry.entity}/${entry.name}/${entry.key}`}
													title={entry.description}
													className="ident"
												>
													<span className="text-muted-foreground">
														{entry.entity} {entry.name}
													</span>{" "}
													{entry.key}
													{entry.value &&
														t(" = {value}", { value: entry.value })}
												</li>
											))}
										</ul>
									) : (
										t("None")
									)}
								</dd>
							</div>
						</dl>
					</section>
				)}
				<nav aria-label={t("Cluster")} className="tabs">
					{(["members", "groups"] as const).map((key) => (
						<button
							key={key}
							type="button"
							aria-current={tab === key ? "page" : undefined}
							className={`tab capitalize ${tab === key ? "active" : ""}`}
							onClick={() => setTab(key)}
						>
							{t(key)}
						</button>
					))}
				</nav>
				{tab === "members" ? (
					<>
						<DataTable
							label={t("Cluster members")}
							loading={!members.data && !members.error}
							rows={members.data ?? []}
							columns={columns}
							rowKey={(member) => member.server_name}
							rowLabel={(member) => member.server_name}
							load={(member) => Math.max(cpu(member) ?? 0, memory(member) ?? 0)}
							reveal
							actions={(member) => {
								const name = member.server_name;
								const evacuated = member.status === "Evacuated";
								return (
									<div className="flex justify-end">
										<IconAction
											label={t("{value} {name}", {
												value: t(evacuated ? "Restore" : "Evacuate"),
												name: name,
											})}
											icon={evacuated ? RestoreIcon : EvacuateIcon}
											onClick={() =>
												setOpen({
													kind: evacuated ? "restore" : "evacuate",
													member,
												})
											}
										/>
										<IconAction
											label={t("Remove {name}", { name: name })}
											icon={DeleteIcon}
											danger
											onClick={() => setOpen({ kind: "remove", member })}
										/>
									</div>
								);
							}}
						/>
						<AddButton onClick={() => setAdding(true)}>
							{t("Add member")}
						</AddButton>
						{!!invitations.data?.length && (
							<section>
								<h2 className="mb-1 text-sm font-medium">
									{t("Pending invitations")}
								</h2>
								<ul className="striped text-sm">
									{invitations.data.map((item) => (
										<li
											key={item.id}
											className="flex h-12 items-center gap-3 rounded-lg px-3"
										>
											<span className="min-w-0 truncate">{item.name}</span>
											<span className="ml-auto text-muted-foreground">
												{item.expires &&
													t("Expires {expires}", {
														expires: formatDate(item.expires),
													})}
											</span>
											<RemoveButton
												label={t("Revoke the invitation of {name}", {
													name: item.name,
												})}
												onClick={() => {
													setFailure(undefined);
													revokeInvitation(item.id).then(
														invitations.refresh,
														(cause: Error) => setFailure(cause.message),
													);
												}}
											/>
										</li>
									))}
								</ul>
							</section>
						)}
					</>
				) : (
					<>
						<Groups
							groups={groups.data ?? []}
							loading={!groups.data && !groups.error}
							onOpen={setGroup}
						/>
						<AddButton onClick={() => setGroup({})}>{t("Add group")}</AddButton>
					</>
				)}
			</div>
			{open && OpenDialog && (
				<OpenDialog
					member={open.member}
					groups={groups.data ?? []}
					onClose={() => setOpen(undefined)}
					onDone={refresh}
				/>
			)}
			{group && (
				<GroupDialog
					target={group}
					members={members.data ?? []}
					onClose={() => setGroup(undefined)}
					onDone={refresh}
				/>
			)}
			{adding && (
				<AddMember
					onClose={() => {
						setAdding(false);
						invitations.refresh();
					}}
				/>
			)}
			{certificate && (
				<CertificateDialog onClose={() => setCertificate(false)} />
			)}
		</>
	);
}
