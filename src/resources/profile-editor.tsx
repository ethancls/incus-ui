// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { path } from "@/create/api";
import type { Profile } from "./api.ts";
import { scopedKey } from "./columns.tsx";
import { DevicesEditor } from "./devices-editor.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Rename } from "./rename.tsx";

export function ProfileEditor({
	profile,
	refresh,
	open,
}: {
	profile: Profile;
	refresh(): void;
	open(id: string): void;
}) {
	const { name, project } = profile;
	const url = path(["profiles", name], { project });
	const keys = useKeys("instance");
	return (
		<div className="space-y-5">
			{name !== "default" && (
				<Rename
					url={url}
					name={name}
					done={(next) => {
						refresh();
						open(scopedKey({ project, name: next }));
					}}
				/>
			)}
			<Definition<Pick<Profile, "description" | "config" | "devices">>
				url={url}
				partial
				writable={["description", "config", "devices"]}
				keys={keys}
				hidden={(key) => key.startsWith("volatile.")}
				onSaved={refresh}
			>
				{(draft, change) => (
					<DevicesEditor
						project={project}
						value={draft.devices}
						onChange={(devices) => change({ devices })}
					/>
				)}
			</Definition>
		</div>
	);
}
