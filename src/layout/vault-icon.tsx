// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import IconBase from "@solar-icons/react/lib/IconBase";
import type { IconProps } from "@solar-icons/react/lib/types";
import { forwardRef } from "react";

/** Solar's second tone, set from the same variables so both follow the theme. */
const shade = {
	color: "var(--solar-secondary-color, currentColor)",
	opacity: "var(--solar-secondary-opacity, 0.5)",
};

/** A safe with its dial, drawn in the Solar bold-duotone manner. */
export const VaultIcon = forwardRef<SVGSVGElement, Omit<IconProps, "ref">>(
	function VaultIcon(props, ref) {
		return (
			<IconBase ref={ref} {...props} iconName="vault-bold-duotone">
				<path
					d="M7.4 2.2H16.6A5.2 5.2 0 0 1 21.8 7.4V16.6A5.2 5.2 0 0 1 16.6 21.8H7.4A5.2 5.2 0 0 1 2.2 16.6V7.4A5.2 5.2 0 0 1 7.4 2.2Z"
					fill="currentColor"
					style={shade}
				/>
				<path
					fillRule="evenodd"
					clipRule="evenodd"
					d="M12 5A7 7 0 1 1 12 19A7 7 0 1 1 12 5ZM12 7.8A4.2 4.2 0 1 0 12 16.2A4.2 4.2 0 1 0 12 7.8Z"
					fill="currentColor"
				/>
				<circle cx="12" cy="12" r="2" fill="currentColor" />
				<path
					d="M12 12H17.6"
					stroke="currentColor"
					strokeWidth="2"
					strokeLinecap="round"
				/>
			</IconBase>
		);
	},
);
