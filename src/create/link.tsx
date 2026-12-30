// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { Glyph } from "@/layout/controls";
import { kinds } from "./kinds.ts";
import { type CreateRequest, kindSlug } from "./store.ts";

const typed = {
	container: "Create container",
	"virtual-machine": "Create virtual machine",
};

/** Leads from a list to the form that adds to it. */
export function CreateLink({ kind, type, pool, project }: CreateRequest) {
	const t = useT();
	const label = t(
		type
			? typed[type]
			: (kinds.find((item) => item.kind === kind)?.create ?? "New"),
	);
	return (
		<Link
			to="/new/$kind"
			params={{ kind: kindSlug[kind] }}
			search={{ type, pool, project }}
			aria-label={label}
			className="primary pointer-coarse:h-11 pointer-coarse:min-w-11"
		>
			<Glyph name="add" />
			<span className="max-sm:hidden">{label}</span>
		</Link>
	);
}
