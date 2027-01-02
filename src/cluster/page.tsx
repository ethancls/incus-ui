// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useCan } from "@/auth/rights";
import { formatNumber, translate, useT } from "@/i18n";
import { formatDate } from "@/instance/api";
import { IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { AddButton, Checkbox, Glyph, Hint } from "@/layout/controls";
import { type Column, DataTable, Ring } from "@/layout/data-table";
import { CertificateIcon, EvacuateIcon, RestoreIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { ReadOnly } from "@/layout/read-only";
import { useRemoval } from "@/layout/removal";
import { Reserved } from "@/layout/reserved";
import { formatBytes } from "@/monitoring/format";
import { LoadError, RefreshButton, Status } from "@/monitoring/panels";
import { AddMember } from "./add-member.tsx";
import {
	type ClusterConfiguration,
	deleteGroup,
	type Group,
	type Invitation,
	type MemberUsage,
	readClustering,
	readGroups,
	readInvitations,
	readUsage,
	removeMember,
	revokeInvitation,
} from "./api.ts";
import { CertificateDialog } from "./certificate.tsx";
import { EnableClustering } from "./enable.tsx";
import { GroupDialog, Groups, type GroupTarget, keptGroup } from "./groups.tsx";
import {
	EditMember,
	EvacuateMember,
	RestoreMember,
} from "./member-dialogs.tsx";

const dialogs = {
	edit: EditMember,
	evacuate: EvacuateMember,
	restore: RestoreMember,
};

const invitationColumns: Column<Invitation>[] = [
	{ key: "name", label: "Name", value: (item) => item.name },
	{
		key: "expires",
		label: "Expires",
		card: "line",
		value: (item) => item.expires || undefined,
		cell: (item) =>
			item.expires ? formatDate(item.expires) : translate("Never"),
	},
];

const cpu = ({ loadAverage, threads }: MemberUsage) =>
	loadAverage === undefined || !threads
		? undefined
		: (loadAverage / threads) * 100;
const memory = ({ memory }: MemberUsage) =>
	memory?.total ? (memory.used / memory.total) * 100 : undefined;

export function ClusterPage() {
	const t = useT();
	const can = useCan();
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
				>
					{t("The cluster could not be read.")}
				</LoadError>
			</>
		);
	if (!clustering.data)
		return (
			<>
				<PageHeader title={t("Cluster")} />
				<Lines />
			</>
		);
	if (!clustering.data.clustered && !can("server.edit")) return <Reserved />;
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
	const edits = useCan()("server.edit");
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
	const refresh = () => {
		members.refresh();
		groups.refresh();
		invitations.refresh();
	};
	const error = members.error ?? groups.error;
	const OpenDialog = open && dialogs[open.kind];
	const memberRemoval = useRemoval<MemberUsage>({
		rows: tab === "members" ? members.data : [],
		rowKey: (member) => member.server_name,
		word: "Remove",
		remove: (member, form) =>
			removeMember(member.server_name, form.has("force")),
		note: () => (
			<>
				<p className="text-muted-foreground">
					{t("The server leaves the cluster and its Incus data is reset.")}
				</p>
				<Checkbox name="force" label={t("Force, even if it does not answer")} />
			</>
		),
		onDone: refresh,
	});
	const groupRemoval = useRemoval<Group>({
		rows: tab === "groups" ? groups.data : [],
		rowKey: (group) => group.name,
		blocked: keptGroup,
		remove: (group) => deleteGroup(group.name),
		onDone: refresh,
	});
	const invitationRemoval = useRemoval<Invitation>({
		rows: tab === "members" ? invitations.data : [],
		rowKey: (item) => item.id,
		rowLabel: (item) => item.name,
		word: "Revoke",
		remove: (item) => revokeInvitation(item.id),
		onDone: invitations.refresh,
	});

	const columns: Column<MemberUsage>[] = [
		{
			key: "name",
			label: "Name",
			value: (member) => member.server_name,
			cell: (member) => (
				<Hint text={member.url}>
					{edits ? (
						<button
							type="button"
							className="item-link"
							onClick={() => setOpen({ kind: "edit", member })}
						>
							{member.server_name}
							<Glyph name="open" />
						</button>
					) : (
						<span>{member.server_name}</span>
					)}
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
				{edits && (
					<IconAction
						label={t("Replace certificate")}
						icon={CertificateIcon}
						onClick={() => setCertificate(true)}
					/>
				)}
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				{error && (
					<LoadError message={error} stale={!!members.data} onRetry={refresh} />
				)}
				{config && edits && (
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
				<div className="list-toolbar">
					{memberRemoval.bar || groupRemoval.bar}
					<nav aria-label={t("Cluster")} className="tabs gives-way">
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
				</div>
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
							selected={memberRemoval.selected}
							onSelect={
								edits
									? (next) => {
											invitationRemoval.onSelect(new Set());
											memberRemoval.onSelect(next);
										}
									: undefined
							}
							actions={
								!edits
									? undefined
									: (member) => {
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
												</div>
											);
										}
							}
						/>
						{edits && (
							<AddButton onClick={() => setAdding(true)}>
								{t("Add member")}
							</AddButton>
						)}
						{edits && !!invitations.data?.length && (
							<section className="space-y-2">
								<div className="list-toolbar flex min-h-9 items-center pointer-coarse:min-h-11">
									{invitationRemoval.bar}
									<h2 className="gives-way text-sm font-medium">
										{t("Pending invitations")}
									</h2>
								</div>
								<DataTable
									label={t("Pending invitations")}
									rows={invitations.data}
									columns={invitationColumns}
									rowKey={(item) => item.id}
									rowLabel={(item) => item.name}
									selected={invitationRemoval.selected}
									onSelect={(next) => {
										memberRemoval.onSelect(new Set());
										invitationRemoval.onSelect(next);
									}}
								/>
							</section>
						)}
					</>
				) : (
					<>
						<ReadOnly when={!edits}>
							<Groups
								groups={groups.data ?? []}
								loading={!groups.data && !groups.error}
								removal={groupRemoval}
								onOpen={setGroup}
							/>
						</ReadOnly>
						{edits && (
							<AddButton onClick={() => setGroup({})}>
								{t("Add group")}
							</AddButton>
						)}
					</>
				)}
			</div>
			{memberRemoval.dialog}
			{groupRemoval.dialog}
			{invitationRemoval.dialog}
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
