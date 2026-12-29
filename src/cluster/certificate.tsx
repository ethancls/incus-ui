// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { updateCertificate } from "./api.ts";
import { DrawerForm, DropFile } from "./form.tsx";

const read = async (data: FormData, field: string) =>
	(data.get(field) as File).text();

export function CertificateDialog({ onClose }: { onClose(): void }) {
	return (
		<DrawerForm
			title="Replace cluster certificate"
			submit="Replace"
			danger
			onClose={onClose}
			onSubmit={async (data) => {
				await updateCertificate(
					await read(data, "certificate"),
					await read(data, "key"),
				);
			}}
		>
			<DropFile name="certificate" label="Certificate (PEM)" />
			<DropFile name="key" label="Private key (PEM)" />
			<p className="text-muted-foreground">
				Clients that trust the current certificate have to accept the new one.
			</p>
		</DrawerForm>
	);
}
