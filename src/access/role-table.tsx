// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Copy, Info, Select } from "@/layout/controls";
import {
	AdminRoleIcon,
	CheckMarkIcon,
	OperatorRoleIcon,
	UserRoleIcon,
	ViewerRoleIcon,
} from "@/layout/icons";
import {
	adminGroup,
	type GroupAccess,
	operatorGroup,
	projectUserGroup,
	projectViewerGroup,
	type Role,
	viewerGroup,
} from "./groups.ts";
import { allows, capabilities, roleNames, roles, scopesOf } from "./roles.ts";
import { Field } from "./ui";

const icons = {
	admin: AdminRoleIcon,
	operator: OperatorRoleIcon,
	user: UserRoleIcon,
	viewer: ViewerRoleIcon,
};

const projectNames = {
	operator: operatorGroup,
	user: projectUserGroup,
	viewer: projectViewerGroup,
};

/** The groups that give a role, with where when that is not plain from the role. */
function Groups({
	role,
	access,
	project,
}: {
	role: Role;
	access: GroupAccess;
	project?: string;
}) {
	const t = useT();
	const list: { group?: string; where?: string }[] = [];
	if (access.standard) {
		if (role === "admin") list.push({ group: adminGroup });
		else if (project) list.push({ group: projectNames[role](project) });
		if (role === "viewer")
			list.push({ group: viewerGroup, where: t("All projects") });
	}
	for (const rule of access.rules)
		if (rule.role === role)
			list.push({
				group: rule.group,
				where:
					rule.project ?? (role === "admin" ? undefined : t("All projects")),
			});
	if (!list.length)
		return <span className="text-muted-foreground">{t("None")}</span>;
	return (
		<ul className="space-y-1 [&_.copy_span]:[word-break:normal] [&_.copy_span]:wrap-anywhere">
			{list.map(({ group, where }) => (
				<li key={[group, where].join("/")} className="min-w-0">
					{group ? (
						<Copy mono value={group} />
					) : (
						<span className="inline-flex items-center gap-1.5 text-muted-foreground">
							{t("Add by hand")}
							<Info about="Add by hand" page="authorization/">
								{t(
									"The standard name of this project could be taken for another group. Give it a group of your own below.",
								)}
							</Info>
						</span>
					)}
					{where && (
						<span className="block text-[13px] break-words text-muted-foreground">
							{where}
						</span>
					)}
				</li>
			))}
		</ul>
	);
}

/** A check or nothing, said in words to a screen reader. */
function Mark({ on }: { on: boolean }) {
	const t = useT();
	return (
		<>
			{on && <CheckMarkIcon aria-hidden="true" className="inline size-5" />}
			<span className="sr-only">{on ? t("Yes") : t("No")}</span>
		</>
	);
}

function RoleName({ role }: { role: Role }) {
	const t = useT();
	const Icon = icons[role];
	return (
		<>
			<Icon aria-hidden="true" className="size-5 shrink-0" />
			{t(roleNames[role])}
		</>
	);
}

/**
 * The four roles side by side, or one at a time where they do not fit. The
 * groups are left out when nobody can tell which ones count.
 */
export function RoleTable({
	access,
	projects,
}: {
	access?: GroupAccess;
	projects: string[];
}) {
	const t = useT();
	const [chosen, setChosen] = useState<string>();
	const [shown, setShown] = useState<Role>("admin");
	const project = projects.find((name) => name === chosen) ?? projects[0];
	const Icon = icons[shown];
	const scope = (role: Role) => {
		const { server, project } = scopesOf(role);
		if (server && project) return t("Whole server or one project");
		return server ? t("Whole server") : t("One project");
	};
	return (
		<div className="@container space-y-3 text-sm">
			{access?.standard && projects.length > 1 && (
				<div className="@xl:max-w-80">
					<Field label={t("Project")}>
						<Select
							label="Project"
							value={project}
							options={projects.map((name) => ({ value: name, label: name }))}
							onChange={setChosen}
						/>
					</Field>
				</div>
			)}
			<table
				aria-label={t("Roles")}
				className="hidden w-full table-fixed border-collapse @xl:table"
			>
				<thead>
					<tr className="border-b">
						<td className="w-1/5" />
						{roles.map((role) => (
							<th key={role} scope="col" className="px-2 py-2 font-medium">
								<span className="flex flex-col items-center gap-1">
									<RoleName role={role} />
								</span>
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{access && (
						<tr className="border-b align-top">
							<th scope="row" className="py-2 pr-2 text-left font-normal">
								{t("Groups")}
							</th>
							{roles.map((role) => (
								<td key={role} className="px-2 py-2 text-center">
									<Groups role={role} access={access} project={project} />
								</td>
							))}
						</tr>
					)}
					{capabilities.map(({ label, actions }) => (
						<tr key={label} className="border-b">
							<th scope="row" className="py-2 pr-2 text-left font-normal">
								{t(label)}
							</th>
							{roles.map((role) => (
								<td key={role} className="px-2 py-2 text-center">
									<Mark on={allows(role, actions)} />
								</td>
							))}
						</tr>
					))}
					<tr>
						<th scope="row" className="py-2 pr-2 text-left font-normal">
							{t("Scope")}
						</th>
						{roles.map((role) => (
							<td
								key={role}
								className="px-2 py-2 text-center text-muted-foreground"
							>
								{scope(role)}
							</td>
						))}
					</tr>
				</tbody>
			</table>
			<div className="space-y-2 @xl:hidden">
				<Select
					label="Role"
					value={shown}
					options={roles.map((value) => ({ value, label: roleNames[value] }))}
					onChange={(role) => setShown(role as Role)}
				/>
				<p className="flex items-center gap-2 pt-1 text-muted-foreground">
					<Icon aria-hidden="true" className="size-5 shrink-0" />
					{scope(shown)}
				</p>
				{access && <Groups role={shown} access={access} project={project} />}
				<ul aria-label={t(roleNames[shown])}>
					{capabilities.map(({ label, actions }) => (
						<li
							key={label}
							className="flex items-center justify-between gap-3 border-t py-2"
						>
							<span className="min-w-0">{t(label)}</span>
							<span className="flex size-5 shrink-0 justify-center">
								<Mark on={allows(shown, actions)} />
							</span>
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}
