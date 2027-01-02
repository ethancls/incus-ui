// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";

/** An address for some bytes, given back once nothing shows them. */
export function useBlobUrl(blob: Blob | undefined) {
	const [made, setMade] = useState<{ blob: Blob; url: string }>();
	useEffect(() => {
		if (!blob) return;
		const url = URL.createObjectURL(blob);
		setMade({ blob, url });
		return () => URL.revokeObjectURL(url);
	}, [blob]);
	return made?.blob === blob ? made?.url : undefined;
}
