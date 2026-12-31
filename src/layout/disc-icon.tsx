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

/** A compact disc, drawn in the Solar bold-duotone manner: disc, hub and shine. */
export const DiscIcon = forwardRef<SVGSVGElement, Omit<IconProps, "ref">>(
	function DiscIcon(props, ref) {
		return (
			<IconBase ref={ref} {...props} iconName="disc-bold-duotone">
				<circle cx="12" cy="12" r="10" fill="currentColor" style={shade} />
				<path
					fillRule="evenodd"
					clipRule="evenodd"
					d="M12 8.5A3.5 3.5 0 1 1 12 15.5A3.5 3.5 0 1 1 12 8.5ZM12 10.7A1.3 1.3 0 1 0 12 13.3A1.3 1.3 0 1 0 12 10.7Z"
					fill="currentColor"
				/>
				<path
					d="M2.94 7.77A10 10 0 0 1 15.42 2.6L14.39 5.42A7 7 0 0 0 5.66 9.04Z"
					fill="currentColor"
				/>
				<path
					d="M21.06 16.23A10 10 0 0 1 8.58 21.4L9.61 18.58A7 7 0 0 0 18.34 14.96Z"
					fill="currentColor"
				/>
			</IconBase>
		);
	},
);
