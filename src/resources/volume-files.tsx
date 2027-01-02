// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Files } from "@/files/files";
import type { Place } from "@/files/source";

/** The files of a custom filesystem volume; `base` is its files address with a query. */
export const VolumeFiles = ({
	base,
	place = {},
	onOpen = () => {},
}: {
	base: string;
	place?: Place;
	onOpen?(place: Place, replace?: boolean): void;
}) => (
	<Files
		source={{
			key: base,
			url: (path) => `${base}&path=${encodeURIComponent(path)}`,
		}}
		place={place}
		onOpen={onOpen}
	/>
);
