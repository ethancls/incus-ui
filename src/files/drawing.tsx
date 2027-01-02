// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useMemo, useState } from "react";
import { useT } from "@/i18n";
import { ImageIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { useBlobUrl } from "./blob-url.ts";
import { encodeText, type TextFormat } from "./content.ts";
import { pictureSize, type Size } from "./picture.ts";
import { Stage } from "./stage.tsx";

/** What a browser gives a drawing that has no size of its own. */
const UNSIZED: Size = { width: 300, height: 150 };

/** An SVG as a picture and nothing else: as one, it can neither run nor fetch anything. */
export default function Drawing({
	name,
	text,
	format,
}: {
	name: string;
	text: string;
	format: TextFormat;
}) {
	const t = useT();
	const [size, setSize] = useState<Size>();
	const [failed, setFailed] = useState<string>();
	const blob = useMemo(
		() =>
			new Blob([encodeText(text, format) ?? text], { type: "image/svg+xml" }),
		[text, format],
	);
	const url = useBlobUrl(blob);
	if (url && failed === url)
		return (
			<div className="grid size-full place-items-center">
				<Empty icon={ImageIcon}>{t("This image cannot be shown")}</Empty>
			</div>
		);
	return (
		<Stage label={name} size={size}>
			{() =>
				url && (
					<img
						src={url}
						alt={name}
						draggable={false}
						className={size ? undefined : "invisible"}
						onError={() => setFailed(url)}
						onLoad={({ currentTarget }) => {
							const own = pictureSize(currentTarget);
							setSize(own.width && own.height ? own : UNSIZED);
						}}
					/>
				)
			}
		</Stage>
	);
}
