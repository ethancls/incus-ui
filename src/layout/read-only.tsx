// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createContext, type ReactNode, useContext } from "react";

const ReadOnlyContext = createContext(false);

/** Whether this person can only look at what is shown here. */
export const useReadOnly = () => useContext(ReadOnlyContext);

/** Shows its content without the means to change it: shared forms and lists follow. */
export const ReadOnly = ({
	when = true,
	children,
}: {
	when?: boolean;
	children: ReactNode;
}) => <ReadOnlyContext value={when}>{children}</ReadOnlyContext>;

/** Fields of a form, drawn as plain text where nobody can change them. */
export function Fields({
	className = "space-y-6",
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	return useReadOnly() ? (
		<fieldset disabled className={`read-only min-w-0 ${className}`}>
			{children}
		</fieldset>
	) : (
		children
	);
}
