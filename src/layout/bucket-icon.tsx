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

/** A bucket, drawn in the Solar bold-duotone manner: handle, rim and pail. */
export const BucketIcon = forwardRef<SVGSVGElement, Omit<IconProps, "ref">>(
	function BucketIcon(props, ref) {
		return (
			<IconBase ref={ref} {...props} iconName="bucket-bold-duotone">
				<path
					d="M6.4 8.6C6.4 5.05 8.9 2.4 12 2.4C15.1 2.4 17.6 5.05 17.6 8.6"
					stroke="currentColor"
					strokeWidth="1.7"
					strokeLinecap="round"
					fill="none"
				/>
				<path
					d="M3.4 7.5C3.4 6.4 4.3 5.5 5.4 5.5H18.6C19.7 5.5 20.6 6.4 20.6 7.5C20.6 8.6 19.7 9.5 18.6 9.5H5.4C4.3 9.5 3.4 8.6 3.4 7.5Z"
					fill="currentColor"
				/>
				<path
					d="M4.7 10.3H19.3L18.25 19.55C18.1 20.95 16.95 22 15.6 22H8.4C7.05 22 5.9 20.95 5.75 19.55L4.7 10.3Z"
					fill="currentColor"
					style={shade}
				/>
			</IconBase>
		);
	},
);
