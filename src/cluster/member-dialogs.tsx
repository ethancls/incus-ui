// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Failure, Field, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Checkbox, Copy, Drawer, Info, Select } from "@/layout/controls";
import { useKeys } from "@/resources/editing/keys.ts";
import { ConfigEditor } from "@/resources/editing/parts.tsx";
import {
	changeMemberState,
	type Group,
	type MemberChange,
	type MemberUsage,
	patchMember,
	putMember,
	readMember,
	removeMember,
	renameMember,
} from "./api.ts";
import { sameConfig, sameStrings } from "./config.ts";
import { Confirm, DrawerForm, Labelled } from "./form.tsx";

/** Incus sets the other roles itself and refuses a change to them. */
const roles = ["database-client", "event-hub", "ovn-chassis"];
const scheduler = "scheduler.instance";

export function EditMember({
	member,
	groups,
	onClose,
	onDone,
}: {
	member: MemberUsage;
	groups: Group[];
	onClose(): void;
	onDone(): void;
}) {
	const loaded = useLoad(`member:${member.server_name}`, (signal) =>
		readMember(member.server_name, signal),
	);
	if (!loaded.data)
		return (
			<Drawer title={member.server_name} open onClose={onClose}>
				{loaded.error ? <Failure>{loaded.error}</Failure> : <Lines />}
			</Drawer>
		);
	return (
		<MemberForm
			key={member.server_name}
			source={loaded.data.data}
			etag={loaded.data.etag}
			groups={groups}
			onClose={onClose}
			onDone={onDone}
		/>
	);
}

function MemberForm({
	source,
	etag,
	groups,
	onClose,
	onDone,
}: {
	source: MemberUsage;
	etag: string;
	groups: Group[];
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const keys = useKeys("cluster");
	const [config, setConfig] = useState<Record<string, string>>(() => {
		const { [scheduler]: _, ...rest } = source.config ?? {};
		return rest;
	});
	const scheduling = source.config?.[scheduler];
	const held = source.roles ?? [];
	return (
		<DrawerForm
			title={source.server_name}
			submit={t("Save")}
			whenChanged
			onClose={onClose}
			confirm={(data) => {
				const next = String(data.get("name")).trim();
				return next && next !== source.server_name
					? {
							title: t("Rename {server_name} to {next}?", {
								server_name: source.server_name,
								next: next,
							}),
							submit: "Rename",
							body: (
								<p className="text-muted-foreground">
									{t("The member takes the new name across the cluster.")}
								</p>
							),
						}
					: undefined;
			}}
			onSubmit={async (data) => {
				const nextName = String(data.get("name")).trim();
				if (!nextName) throw new Error(t("Name is required."));
				const mode = String(data.get("scheduler"));
				const description = String(data.get("description"));
				const failure_domain = String(data.get("domain"));
				const rolesNext = [
					...held.filter((role) => !roles.includes(role)),
					...data.getAll("role").map(String),
				];
				const groupsNext = data.getAll("group").map(String);
				const configNext = {
					...config,
					...(mode && { [scheduler]: mode }),
				};
				const full: MemberChange = {
					description,
					failure_domain,
					roles: rolesNext,
					groups: groupsNext,
					config: configNext,
				};
				if (nextName !== source.server_name) {
					await putMember(source.server_name, full, etag);
					await renameMember(source.server_name, nextName);
				} else {
					const change: Partial<MemberChange> = {};
					if (description !== (source.description ?? ""))
						change.description = description;
					if (failure_domain !== (source.failure_domain ?? ""))
						change.failure_domain = failure_domain;
					if (!sameStrings(rolesNext, source.roles ?? []))
						change.roles = rolesNext;
					if (!sameStrings(groupsNext, source.groups ?? []))
						change.groups = groupsNext;
					if (!sameConfig(configNext, source.config ?? {}))
						change.config = configNext;
					if (Object.keys(change).length)
						await patchMember(source.server_name, change, etag);
				}
				onDone();
			}}
		>
			<Field label={t("Name")}>
				<input
					name="name"
					required
					defaultValue={source.server_name}
					className="input"
				/>
			</Field>
			<div className="font-mono text-[13px]">
				<Copy value={source.url} />
			</div>
			<Field label={t("Description")}>
				<input
					name="description"
					defaultValue={source.description}
					className="input"
				/>
			</Field>
			<Labelled
				label={t("Failure domain")}
				info={
					<Info
						about="failure domains"
						page="explanation/clustering/#failure-domains"
					>
						{t(
							"When a member goes offline, its database role goes first to a member of the same domain.",
						)}
					</Info>
				}
			>
				<input
					name="domain"
					required
					aria-label={t("Failure domain")}
					defaultValue={source.failure_domain}
					className="input"
				/>
			</Labelled>
			<Labelled
				label={t("Instance placement")}
				info={
					<Info
						about="instance placement"
						page="explanation/clustering/#clustering-instance-placement"
					>
						<p>
							{t("Controls how instances are scheduled to run on this member.")}
						</p>
						<div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg bg-muted/60 px-2.5 py-1.5">
							<span className="text-xs font-medium text-foreground">
								{t("Default")}
							</span>
							<span className="min-w-0 font-mono text-xs leading-5 break-words text-foreground">
								scheduler.instance{" "}
								<span className="text-muted-foreground">=</span> all
							</span>
						</div>
					</Info>
				}
			>
				<Select
					label={t("Instance placement")}
					name="scheduler"
					defaultValue={scheduling ?? ""}
					options={[
						{ value: "", label: "Default" },
						{ value: "all", label: "All" },
						{ value: "manual", label: t("Manual only") },
						{ value: "group", label: t("Group only") },
					]}
				/>
			</Labelled>
			<fieldset>
				<legend className="mb-1 flex items-center gap-1 text-[13px] text-muted-foreground">
					{t("Roles")}
					<Info
						about="member roles"
						page="explanation/clustering/#member-roles"
					>
						{t(
							"Jobs you can give a member. Database roles are set by Incus itself.",
						)}
					</Info>
				</legend>
				<div className="flex flex-wrap gap-x-4 gap-y-2">
					{roles.map((role) => (
						<Checkbox
							key={role}
							name="role"
							label={role}
							value={role}
							defaultChecked={held.includes(role)}
						/>
					))}
				</div>
			</fieldset>
			<fieldset>
				<legend className="mb-1 text-[13px] text-muted-foreground">
					{t("Groups")}
				</legend>
				<div className="flex flex-wrap gap-x-4 gap-y-2">
					{groups.map(({ name }) => (
						<Checkbox
							key={name}
							name="group"
							label={name}
							value={name}
							defaultChecked={source.groups?.includes(name)}
						/>
					))}
				</div>
			</fieldset>
			<ConfigEditor
				value={config}
				keys={keys.filter(({ name }) => name !== scheduler)}
				onChange={setConfig}
			/>
		</DrawerForm>
	);
}

export function EvacuateMember({
	member,
	onClose,
	onDone,
}: {
	member: MemberUsage;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	return (
		<Confirm
			title={t("Evacuate {server_name}?", { server_name: member.server_name })}
			submit={t("Evacuate")}
			danger
			onClose={onClose}
			onSubmit={async (data) => {
				await changeMemberState(
					member.server_name,
					"evacuate",
					String(data.get("mode")),
				).finally(onDone);
			}}
		>
			<Labelled label={t("Instances")}>
				<Select
					label={t("Instances")}
					name="mode"
					defaultValue=""
					options={[
						{ value: "", label: t("As each instance is set") },
						{ value: "migrate", label: "Migrate" },
						{ value: "live-migrate", label: t("Live migrate") },
						{ value: "refresh-migrate", label: t("Refresh and migrate") },
						{ value: "stop", label: "Stop" },
						{ value: "stateful-stop", label: t("Stop, keeping state") },
						{ value: "force-stop", label: t("Force stop") },
					]}
				/>
			</Labelled>
			<p className="text-muted-foreground">
				{member.instances
					? t("{instances} on this member.", { instances: member.instances })
					: t("No instance on this member.")}
			</p>
		</Confirm>
	);
}

export function RestoreMember({
	member,
	onClose,
	onDone,
}: {
	member: MemberUsage;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	return (
		<Confirm
			title={t("Restore {server_name}?", { server_name: member.server_name })}
			submit={t("Restore")}
			onClose={onClose}
			onSubmit={async () => {
				await changeMemberState(member.server_name, "restore").finally(onDone);
			}}
		>
			<p className="text-muted-foreground">
				{t("Its evacuated instances move back.")}
			</p>
		</Confirm>
	);
}

export function RemoveMember({
	member,
	onClose,
	onDone,
}: {
	member: MemberUsage;
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	return (
		<Confirm
			title={t("Remove {server_name}?", { server_name: member.server_name })}
			submit={t("Remove")}
			danger
			onClose={onClose}
			onSubmit={async (data) => {
				await removeMember(member.server_name, data.has("force"));
				onDone();
			}}
		>
			<p className="text-muted-foreground">
				{t("The server leaves the cluster and its Incus data is reset.")}
			</p>
			<Checkbox name="force" label={t("Force, even if it does not answer")} />
		</Confirm>
	);
}
