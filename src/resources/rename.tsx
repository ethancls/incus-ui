// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Field } from "@/instance/ui";
import { RenameIcon } from "@/layout/icons";
import { post } from "./editing/api.ts";
import { Modal } from "./editing/parts.tsx";

/** Renaming is a POST of the new name; `done` moves the view to it. */
export function Rename({
	url,
	name,
	done,
}: {
	url: string;
	name: string;
	done(next: string): void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				<RenameIcon className="size-4 text-primary" />
				Rename
			</button>
			{open && (
				<Modal
					title={`Rename ${name}`}
					submit="Rename"
					onClose={() => setOpen(false)}
					onSubmit={async (form) => {
						const next = String(form.get("name")).trim();
						if (next === name) return;
						await post(url, { name: next });
						done(next);
					}}
				>
					<Field label="Name">
						<input name="name" required defaultValue={name} className="input" />
					</Field>
				</Modal>
			)}
		</>
	);
}
