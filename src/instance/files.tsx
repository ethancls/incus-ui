// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCan } from "@/auth/rights";
import { Files } from "@/files/files";
import type { Place } from "@/files/source";
import { ReadOnly } from "@/layout/read-only";
import { instancePath } from "./api.ts";
import { useInstance } from "./context.ts";
import { StartButton } from "./ui.tsx";

export function InstanceFiles() {
	const { instance } = useInstance();
	const { project, name, status } = instance;
	const navigate = useNavigate();
	const { path, file }: Place = useSearch({ strict: false });
	const edits = useCan()("instance.files", project, name);
	return (
		<ReadOnly when={!edits}>
			<Files
				source={{
					key: `${project}/${name}`,
					url: (target) =>
						instancePath(
							{ project, name },
							`/files?path=${encodeURIComponent(target)}`,
						),
					named: true,
				}}
				place={{ path, file }}
				onOpen={(place, replace) =>
					void navigate({ to: ".", search: place as never, replace })
				}
				stopped={status === "Stopped" ? <StartButton /> : undefined}
			/>
		</ReadOnly>
	);
}
