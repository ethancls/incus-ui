// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	BucketsIcon,
	DiscIcon,
	ImagesIcon,
	InstancesIcon,
	NetworksIcon,
	ProfilesIcon,
	ProjectIcon,
	StorageIcon,
	VolumesIcon,
} from "@/layout/icons";
import type { CreateKind } from "./store.ts";

export const kinds: {
	kind: CreateKind;
	label: string;
	noun: string;
	icon: typeof ImagesIcon;
}[] = [
	{
		kind: "instance",
		label: "Instance",
		noun: "instance",
		icon: InstancesIcon,
	},
	{ kind: "image", label: "Image", noun: "image", icon: ImagesIcon },
	{ kind: "profile", label: "Profile", noun: "profile", icon: ProfilesIcon },
	{ kind: "network", label: "Network", noun: "network", icon: NetworksIcon },
	{
		kind: "pool",
		label: "Storage pool",
		noun: "storage pool",
		icon: StorageIcon,
	},
	{ kind: "volume", label: "Volume", noun: "volume", icon: VolumesIcon },
	{ kind: "bucket", label: "Bucket", noun: "bucket", icon: BucketsIcon },
	{ kind: "iso", label: "ISO", noun: "ISO", icon: DiscIcon },
	{ kind: "project", label: "Project", noun: "project", icon: ProjectIcon },
];
