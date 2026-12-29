// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Column } from "@/layout/data-table";
import { type Bucket, deleteBucket, readBuckets } from "./api.ts";
import { BucketEditor } from "./bucket-editor.tsx";
import { muted, nameColumn, projectColumn, scopedKey } from "./columns.tsx";
import { configFields } from "./details.tsx";
import { ResourcePage } from "./resource-page.tsx";

const columns: Column<Bucket>[] = [
	nameColumn(),
	{
		key: "description",
		label: "Description",
		value: (bucket) => bucket.description || undefined,
		cell: (bucket) => muted(bucket.description),
	},
	{ key: "pool", label: "Pool", value: (bucket) => bucket.pool },
	{ key: "url", label: "S3 URL", value: (b) => b.s3_url || undefined },
	projectColumn(),
];

export function BucketsPage() {
	return (
		<ResourcePage<Bucket>
			title="Buckets"
			read={readBuckets}
			columns={columns}
			rowKey={scopedKey}
			rowLabel={(bucket) => bucket.name}
			details={(bucket) => [
				["Description", bucket.description],
				["Pool", bucket.pool],
				["Project", bucket.project],
				["S3 URL", bucket.s3_url],
				...configFields(bucket.config),
			]}
			remove={deleteBucket}
			editor={(bucket, { refresh }) => (
				<BucketEditor bucket={bucket} refresh={refresh} />
			)}
		/>
	);
}
