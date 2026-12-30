// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createFileRoute } from "@tanstack/react-router";
import { CreatePage } from "@/create/page";
import { type CreatePresets, kindOf } from "@/create/store";
import { NotFound } from "@/layout/not-found";

const cameFromInstance = (search: Record<string, unknown>) =>
	search.from === "instance";

export const Route = createFileRoute("/_ui/new/$kind")({
	validateSearch: (search: Record<string, unknown>): CreatePresets => {
		const presets: CreatePresets = {};
		if (search.type === "virtual-machine" || search.type === "container")
			presets.type = search.type;
		if (
			search.source === "remote" ||
			search.source === "local" ||
			search.source === "iso" ||
			search.source === "backup"
		)
			presets.source = search.source;
		if (cameFromInstance(search)) presets.from = "instance";
		if (typeof search.iso === "string") presets.iso = search.iso;
		if (typeof search.pool === "string") presets.pool = search.pool;
		if (typeof search.project === "string") presets.project = search.project;
		return presets;
	},
	component: RouteComponent,
});

function RouteComponent() {
	const { kind } = Route.useParams();
	const presets = Route.useSearch();
	const create = kindOf(kind);
	return create ? <CreatePage kind={create} presets={presets} /> : <NotFound />;
}
