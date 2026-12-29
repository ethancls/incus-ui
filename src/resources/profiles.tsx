// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Column } from "@/layout/data-table";
import { deleteProfile, type Profile, readProfiles } from "./api.ts";
import {
	muted,
	nameColumn,
	projectColumn,
	scopedKey,
	usedColumn,
} from "./columns.tsx";
import { configFields } from "./details.tsx";
import { ProfileEditor } from "./profile-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

const devices = (profile: Profile) =>
	Object.keys(profile.devices ?? {}).join(", ");

const columns: Column<Profile>[] = [
	nameColumn(),
	{
		key: "description",
		label: "Description",
		value: (profile) => profile.description || undefined,
		cell: (profile) => muted(profile.description),
	},
	{ key: "devices", label: "Devices", value: (p) => devices(p) || undefined },
	projectColumn(),
	usedColumn(),
];

export function ProfilesPage() {
	return (
		<ResourcePage
			title="Profiles"
			read={readProfiles}
			columns={columns}
			rowKey={scopedKey}
			rowLabel={(profile) => profile.name}
			details={(profile) => [
				["Description", profile.description],
				["Project", profile.project],
				...Object.entries(profile.devices ?? {}).map(
					([name, device]): [string, string] => [
						`Device ${name}`,
						Object.entries(device)
							.filter(([key]) => key !== "name")
							.map(([key, value]) => `${key}=${value}`)
							.join(", "),
					],
				),
				...configFields(profile.config),
			]}
			usedBy={(profile) => profile.used_by}
			remove={deleteProfile}
			editor={(profile, { refresh, open }) => (
				<ProfileEditor profile={profile} refresh={refresh} open={open} />
			)}
			removable={(profile) =>
				profile.name !== "default" && !profile.used_by?.length
			}
		/>
	);
}
