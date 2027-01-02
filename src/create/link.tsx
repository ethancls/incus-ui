// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { ContainersIcon, MachineIcon, NewIcon } from "@/layout/icons";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { kinds } from "./kinds.ts";
import { type CreateRequest, createAction, kindSlug } from "./store.ts";

const typed = {
	container: { create: "Create container", icon: ContainersIcon },
	"virtual-machine": { create: "Create virtual machine", icon: MachineIcon },
};

/** Leads from a list to the form that adds to it, for those who may add. */
export function CreateLink({ kind, type, pool, project }: CreateRequest) {
	const t = useT();
	const { create, icon: Icon } = (type
		? typed[type]
		: kinds.find((item) => item.kind === kind)) ?? {
		create: "New",
		icon: NewIcon,
	};
	const label = t(create);
	const can = useCan();
	const { scope } = useProjectScope();
	if (!can(createAction(kind), project ?? scope.project)) return null;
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
