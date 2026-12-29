// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createContext, useContext } from "react";
import { useT } from "@/i18n";
import type { InstanceDetail } from "./api.ts";

export const InstanceContext = createContext<
	{ instance: InstanceDetail; refresh(): void } | undefined
>(undefined);

export function useInstance() {
	const t = useT();
	const value = useContext(InstanceContext);
	if (!value)
		throw new Error(t("useInstance must be used within InstancePage"));
	return value;
}
