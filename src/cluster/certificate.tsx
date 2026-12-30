// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { DrawerForm } from "@/instance/ui";
import { updateCertificate } from "./api.ts";
import { DropFile } from "./form.tsx";

const read = async (data: FormData, field: string) =>
	(data.get(field) as File).text();

export function CertificateDialog({ onClose }: { onClose(): void }) {
	const t = useT();
	return (
		<DrawerForm
			title={t("Replace cluster certificate")}
			submit={t("Replace")}
			danger
			onClose={onClose}
			onSubmit={async (data) => {
				await updateCertificate(
					await read(data, "certificate"),
					await read(data, "key"),
				);
			}}
		>
			<DropFile name="certificate" label={t("Certificate (PEM)")} />
			<DropFile name="key" label={t("Private key (PEM)")} />
			<p className="text-muted-foreground">
				{t(
					"Clients that trust the current certificate have to accept the new one.",
				)}
			</p>
		</DrawerForm>
	);
}
