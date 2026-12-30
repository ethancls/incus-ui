// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";

/** A few exclusive choices shown side by side. */
export function Choices<T extends string>({
	label,
	options,
	value,
	onChange,
}: {
	label: string;
	options: { key: T; label: string; disabled?: boolean }[];
	value: NoInfer<T>;
	onChange(value: NoInfer<T>): void;
}) {
	const t = useT();
	return (
		<fieldset className="flex rounded-lg bg-muted p-0.5">
			<legend className="sr-only">{t(label)}</legend>
			{options.map((option) => (
				<label
					key={option.key}
					className="flex h-8 flex-1 cursor-pointer items-center justify-center rounded-md px-2 text-center text-muted-foreground transition-colors duration-150 hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-disabled:cursor-default has-disabled:opacity-40 has-focus-visible:ring-2 has-focus-visible:ring-ring/60 pointer-coarse:h-11"
				>
					<input
						type="radio"
						name={label}
						className="sr-only"
						checked={value === option.key}
						disabled={option.disabled}
						onChange={() => onChange(option.key)}
					/>
					{t(option.label)}
				</label>
			))}
		</fieldset>
	);
}
