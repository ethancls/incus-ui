// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { DrawerForm, Field } from "@/instance/ui.tsx";
import { useLoad } from "@/instance/use-load.ts";
import { Announcement } from "@/layout/announcement";
import type { Bucket } from "./api.ts";
import {
	BUCKETS_KEY,
	isWildcard,
	type Listener,
	readListeners,
	setListener,
} from "./bucket-address-api.ts";

/** Says why a bucket has no S3 URL, and offers to set the address. */
export function BucketAddress({
	bucket,
	onApplied,
}: {
	bucket: Bucket;
	onApplied(): void;
}) {
	const t = useT();
	const { data, refresh } = useLoad(`listeners:${bucket.pool}`, (signal) =>
		readListeners(bucket.pool, signal),
	);
	const can = useCan();
	const [open, setOpen] = useState(false);
	const own = data?.find(({ member }) => !member || member === bucket.location);
	if (bucket.s3_url || !data || !own?.online) return null;
	const applied = () => {
		refresh();
		onApplied();
	};
	return (
		<>
			<Announcement
				tone="warning"
				title={t("This bucket has no S3 URL")}
				message={
					own.address
						? t(
								"{key} is set, but Incus is not listening on {address}. Check that the address belongs to this server and that the port is free.",
								{ key: BUCKETS_KEY, address: own.address },
							)
						: t(
								"The Incus S3 server is not listening: the server setting {key} is not set.",
								{ key: BUCKETS_KEY },
							)
				}
				actions={
					can("server.edit") && (
						<button
							type="button"
							className="primary"
							onClick={() => setOpen(true)}
						>
							{t("Configure")}
						</button>
					)
				}
			/>
			{open && (
				<AddressForm
					listeners={data}
					onClose={() => {
						setOpen(false);
						applied();
					}}
				/>
			)}
		</>
	);
}

function AddressForm({
	listeners,
	onClose,
}: {
	listeners: Listener[];
	onClose(): void;
}) {
	const t = useT();
	const clustered = listeners.some(({ member }) => member);
	const save = async (form: FormData) => {
		const changes = listeners
			.filter(({ online }) => online)
			.map((item) => ({
				...item,
				next: String(form.get(`address:${item.member}`) ?? "").trim(),
			}))
			.filter(({ next, address }) => next && next !== address);
		if (changes.some(({ next }) => isWildcard(next)))
			throw new Error(
				t("Use the server's own address: a wildcard gives an unusable S3 URL."),
			);
		for (const { member, next } of changes) {
			try {
				await setListener(member, next);
			} catch (cause) {
				throw new Error(
					member
						? t("{type}: {value}", { type: member, value: message(cause) })
						: message(cause),
				);
			}
		}
	};
	return (
		<DrawerForm
			title={t("S3 address")}
			submit={t("Apply")}
			onSubmit={save}
			onClose={onClose}
		>
			<p className="text-muted-foreground">
				{clustered
					? t(
							"Address and port Incus listens on for S3. Each cluster member has its own setting.",
						)
					: t("Address and port Incus listens on for S3.")}
			</p>
			{listeners.map(({ member, online, address, proposed }) => (
				<Field key={member} label={member || "Address"}>
					<input
						name={`address:${member}`}
						className="input font-mono"
						defaultValue={address || proposed}
						disabled={!online}
						placeholder={online ? "192.0.2.10:8555" : t("Offline")}
						autoComplete="off"
						spellCheck={false}
					/>
				</Field>
			))}
		</DrawerForm>
	);
}
