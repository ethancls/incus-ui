// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate, useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { type Bucket, deleteBucket, readBuckets } from "./api.ts";
import { BucketEditor } from "./bucket-editor.tsx";
import { muted, nameColumn, projectColumn, scopedKey } from "./columns.tsx";
import { ResourcePage } from "./resource-page.tsx";

const columns: Column<Bucket>[] = [
	nameColumn(),
	{
		key: "description",
		label: "Description",
		priority: 2,
		clip: true,
		value: (bucket) => bucket.description || undefined,
		cell: (bucket) => muted(bucket.description),
	},
	{
		key: "pool",
		label: "Pool",
		value: (bucket) => bucket.pool,
		card: "line",
	},
	{
		key: "url",
		label: "S3 URL",
		card: "line",
		value: (b) => b.s3_url || undefined,
		cell: (b) =>
			b.s3_url ? <Copy mono value={b.s3_url} /> : translate("None"),
	},
	projectColumn(),
];

export function BucketsPage() {
	const t = useT();
	return (
		<ResourcePage<Bucket>
			title={t("Buckets")}
			kind="bucket"
			empty={{
				title: t("No bucket yet"),
				help: t("A bucket stores objects over S3 on a pool."),
			}}
			read={readBuckets}
			columns={columns}
			rowKey={scopedKey}
			rowLabel={(bucket) => bucket.name}
			details={() => []}
			full
			creates="bucket"
			remove={deleteBucket}
			editor={(bucket, { refresh }) => (
				<BucketEditor bucket={bucket} refresh={refresh} />
			)}
		/>
	);
}
