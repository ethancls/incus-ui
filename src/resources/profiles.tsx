// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import type { Column } from "@/layout/data-table";
import { deleteProfile, type Profile, readProfiles } from "./api.ts";
import {
	muted,
	nameColumn,
	projectColumn,
	scopedKey,
	usedColumn,
} from "./columns.tsx";
import { builtIn, inUse } from "./kept.ts";
import { ProfileEditor } from "./profile-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

const devices = (profile: Profile) =>
	Object.keys(profile.devices ?? {}).join(", ");

const columns: Column<Profile>[] = [
	nameColumn(),
	{
		key: "description",
		label: "Description",
		clip: true,
		card: "line",
		value: (profile) => profile.description || undefined,
		cell: (profile) => muted(profile.description),
	},
	{
		key: "devices",
		label: "Devices",
		value: (p) => devices(p) || undefined,
		priority: 2,
		clip: true,
	},
	projectColumn(),
	usedColumn(),
];

export function ProfilesPage() {
	const t = useT();
	return (
		<ResourcePage
			title={t("Profiles")}
			kind="profile"
			empty={{
				title: t("No profile yet"),
				help: t("A profile applies options and devices to instances."),
			}}
			read={readProfiles}
			columns={columns}
			rowKey={scopedKey}
			rowLabel={(profile) => profile.name}
			details={(profile) => [["Project", profile.project]]}
			usedBy={(profile) => profile.used_by}
			full
			creates="profile"
			remove={deleteProfile}
			editor={(profile, { refresh, open }) => (
				<ProfileEditor profile={profile} refresh={refresh} open={open} />
			)}
			blocked={(profile) => builtIn(profile.name) ?? inUse(profile.used_by)}
		/>
	);
}
