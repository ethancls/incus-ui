// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { Segmented } from "@/layout/controls";
import { Label, type Span } from "./form.tsx";

/** A few exclusive choices shown side by side in a form. */
export function Choices<T extends string>({
	label,
	info,
	span,
	options,
	value,
	onChange,
}: {
	label: string;
	info?: ReactNode;
	span?: Span;
	options: { key: T; label: string; disabled?: boolean }[];
	value: NoInfer<T>;
	onChange(value: NoInfer<T>): void;
}) {
	const t = useT();
	return (
		<div className="field min-w-0" data-span={span}>
			<Label info={info}>{t(label)}</Label>
			<Segmented<T>
				label={t(label)}
				value={value}
				onChange={onChange}
				choices={options.map((option) => ({
					value: option.key,
					label: t(option.label),
					disabled: option.disabled,
				}))}
				className="mt-0!"
			/>
		</div>
	);
}
