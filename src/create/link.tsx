// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { ContainersIcon, MachineIcon, NewIcon } from "@/layout/icons";
import { kinds } from "./kinds.ts";
import { type CreateRequest, kindSlug } from "./store.ts";

const typed = {
	container: { create: "Create container", icon: ContainersIcon },
	"virtual-machine": { create: "Create virtual machine", icon: MachineIcon },
};

/** Leads from a list to the form that adds to it. */
export function CreateLink({ kind, type, pool, project }: CreateRequest) {
	const t = useT();
	const { create, icon: Icon } = (type
		? typed[type]
		: kinds.find((item) => item.kind === kind)) ?? {
		create: "New",
		icon: NewIcon,
	};
	const label = t(create);
	return (
		<Link
			to="/new/$kind"
			params={{ kind: kindSlug[kind] }}
			search={{ type, pool, project }}
			aria-label={label}
			className="primary pointer-coarse:h-11"
		>
			<Icon className="size-4 shrink-0" />
			<span className="max-sm:hidden">{label}</span>
			<span className="sm:hidden">{t("Create")}</span>
		</Link>
	);
}
