// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { Secret } from "@/layout/secret";

/** The secret key of a bucket under its name. */
export function SecretValue({ value }: { value: string }) {
	const t = useT();
	return (
		<div className="min-w-0">
			<p className="mb-1 text-[13px] text-muted-foreground">
				{t("Secret key")}
			</p>
			<Secret name={t("Secret key").toLowerCase()} value={value} />
		</div>
	);
}
