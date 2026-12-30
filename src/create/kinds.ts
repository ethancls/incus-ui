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
	/** The button that leads to the form, and the title of the form. */
	create: string;
	icon: typeof ImagesIcon;
}[] = [
	{
		kind: "instance",
		label: "Instance",
		noun: "instance",
		create: "Create instance",
		icon: InstancesIcon,
	},
	{
		kind: "image",
		label: "Image",
		noun: "image",
		create: "Create image",
		icon: ImagesIcon,
	},
	{
		kind: "profile",
		label: "Profile",
		noun: "profile",
		create: "Create profile",
		icon: ProfilesIcon,
	},
	{
		kind: "network",
		label: "Network",
		noun: "network",
		create: "Create network",
		icon: NetworksIcon,
	},
	{
		kind: "acl",
		label: "ACL",
		noun: "ACL",
		create: "Create ACL",
		icon: AclIcon,
	},
	{
		kind: "address-set",
		label: "Address set",
		noun: "address set",
		create: "Create address set",
		icon: AddressSetsIcon,
	},
	{
		kind: "zone",
		label: "Zone",
		noun: "zone",
		create: "Create zone",
		icon: ZonesIcon,
	},
	{
		kind: "integration",
		label: "Integration",
		noun: "integration",
		create: "Create integration",
		icon: IntegrationsIcon,
	},
	{
		kind: "pool",
		label: "Storage pool",
		noun: "storage pool",
		create: "Create storage pool",
		icon: StorageIcon,
	},
	{
		kind: "volume",
		label: "Volume",
		noun: "volume",
		create: "Create volume",
		icon: VolumesIcon,
	},
	{
		kind: "bucket",
		label: "Bucket",
		noun: "bucket",
		create: "Create bucket",
		icon: BucketsIcon,
	},
	{
		kind: "iso",
		label: "ISO",
		noun: "ISO",
		create: "Create ISO",
		icon: DiscIcon,
	},
	{
		kind: "project",
		label: "Project",
		noun: "project",
		create: "Create project",
		icon: ProjectIcon,
	},
];
