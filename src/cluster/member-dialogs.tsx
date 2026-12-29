// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Field } from "@/instance/ui";
import { Checkbox, Copy, Info, Select } from "@/layout/controls";
import {
	changeMemberState,
	type Group,
	type MemberUsage,
	removeMember,
	updateMember,
} from "./api.ts";
import { formatConfig, parseConfig } from "./config.ts";
import { FormDialog, Labelled } from "./form.tsx";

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
	const { [scheduler]: scheduling, ...config } = member.config ?? {};
	const held = member.roles ?? [];
	return (
		<FormDialog
			title={member.server_name}
			submit="Save"
			whenChanged
			onClose={onClose}
			onSubmit={async (data) => {
				const mode = String(data.get("scheduler"));
				await updateMember(member.server_name, {
					description: String(data.get("description")),
					failure_domain: String(data.get("domain")),
					roles: [
						...held.filter((role) => !roles.includes(role)),
						...data.getAll("role").map(String),
					],
					groups: data.getAll("group").map(String),
					config: {
						...parseConfig(String(data.get("config"))),
						...(mode && { [scheduler]: mode }),
					},
				});
				onDone();
			}}
		>
			<div className="font-mono text-[13px]">
				<Copy value={member.url} />
			</div>
			<Field label="Description">
				<input
					name="description"
					defaultValue={member.description}
					className="input"
				/>
			</Field>
			<Labelled
				label="Failure domain"
				info={
					<Info
						about="failure domains"
						page="explanation/clustering/#failure-domains"
					>
						When a member goes offline, its database role goes first to a member
						of the same domain.
					</Info>
				}
			>
				<input
					name="domain"
					required
					aria-label="Failure domain"
					defaultValue={member.failure_domain}
					className="input"
				/>
			</Labelled>
			<Labelled
				label="Instance placement"
				info={
					<Info
						about="instance placement"
						page="explanation/clustering/#clustering-instance-placement"
					>
						Controls how instances are scheduled to run on this member. Default:
						all.
					</Info>
				}
			>
				<Select
					label="Instance placement"
					name="scheduler"
					defaultValue={scheduling ?? ""}
					options={[
						{ value: "", label: "Default" },
						{ value: "all", label: "All" },
						{ value: "manual", label: "Manual only" },
						{ value: "group", label: "Group only" },
					]}
				/>
			</Labelled>
			<fieldset>
				<legend className="mb-1 flex items-center gap-1 text-[13px] text-muted-foreground">
					Roles
					<Info
						about="member roles"
						page="explanation/clustering/#member-roles"
					>
						Jobs you can give a member. Database roles are set by Incus itself.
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
					Groups
				</legend>
				<div className="flex flex-wrap gap-x-4 gap-y-2">
					{groups.map(({ name }) => (
						<Checkbox
							key={name}
							name="group"
							label={name}
							value={name}
							defaultChecked={member.groups?.includes(name)}
						/>
					))}
				</div>
			</fieldset>
			<Field label="Configuration">
				<textarea
					name="config"
					rows={3}
					defaultValue={formatConfig(config)}
					placeholder="user.key=value"
					className="input font-mono"
				/>
			</Field>
		</FormDialog>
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
	return (
		<FormDialog
			title={`Evacuate ${member.server_name}?`}
			submit="Evacuate"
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
			<Labelled label="Instances">
				<Select
					label="Instances"
					name="mode"
					defaultValue=""
					options={[
						{ value: "", label: "As each instance is set" },
						{ value: "migrate", label: "Migrate" },
						{ value: "live-migrate", label: "Live migrate" },
						{ value: "refresh-migrate", label: "Refresh and migrate" },
						{ value: "stop", label: "Stop" },
						{ value: "stateful-stop", label: "Stop, keeping state" },
						{ value: "force-stop", label: "Force stop" },
					]}
				/>
			</Labelled>
			<p className="text-muted-foreground">
				{member.instances
					? `${member.instances} on this member.`
					: "No instance on this member."}
			</p>
		</FormDialog>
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
	return (
		<FormDialog
			title={`Restore ${member.server_name}?`}
			submit="Restore"
			onClose={onClose}
			onSubmit={async () => {
				await changeMemberState(member.server_name, "restore").finally(onDone);
			}}
		>
			<p className="text-muted-foreground">
				Its evacuated instances move back.
			</p>
		</FormDialog>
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
	return (
		<FormDialog
			title={`Remove ${member.server_name}?`}
			submit="Remove"
			danger
			onClose={onClose}
			onSubmit={async (data) => {
				await removeMember(member.server_name, data.has("force"));
				onDone();
			}}
		>
			<p className="text-muted-foreground">
				The server leaves the cluster and its Incus data is reset.
			</p>
			<Checkbox name="force" label="Force, even if it does not answer" />
		</FormDialog>
	);
}
