// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	AclIcon,
	AddressSetsIcon,
	BucketsIcon,
	DiscIcon,
	ImagesIcon,
	InstancesIcon,
	IntegrationsIcon,
	NetworksIcon,
	ProfilesIcon,
	ProjectIcon,
	StorageIcon,
	VolumesIcon,
	ZonesIcon,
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
	{ kind: "acl", label: "ACL", noun: "ACL", icon: AclIcon },
	{
		kind: "address-set",
		label: "Address set",
		noun: "address set",
		icon: AddressSetsIcon,
	},
	{ kind: "zone", label: "Zone", noun: "zone", icon: ZonesIcon },
	{
		kind: "integration",
		label: "Integration",
		noun: "integration",
		icon: IntegrationsIcon,
	},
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
