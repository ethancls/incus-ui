// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import { ask, Detail } from "./connection-details.tsx";
import { Failure } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

const ADDRESS = "127.0.0.1:2222";

/** How to open the files elsewhere: a browser cannot speak SFTP, the Incus client can. */
export function SftpAccess({
	url,
	serve,
	mount,
}: {
	url: string;
	/** Opens an SFTP server; the address to listen on is added here. */
	serve: string;
	/** Mounts the files in a folder. */
	mount: string;
}) {
	const t = useT();
	// Only a real refusal is worth showing, such as a missing permission.
	const { error } = useLoad(url, (signal) => ask(url, undefined, signal));
	return (
		<div className="space-y-6 text-sm">
			<p className="text-muted-foreground">
				{t(
					"A browser cannot open SFTP. Run one of these on a computer whose Incus client is connected to this server.",
				)}
			</p>
			{error && <Failure>{error}</Failure>}
			<section className="space-y-3">
				<h3 className="font-medium">{t("With FileZilla or another client")}</h3>
				<Detail label={t("Command")}>
					<Copy value={`${serve} --listen ${ADDRESS}`} />
				</Detail>
				<Detail label={t("Address")}>
					<Copy value={`sftp://${ADDRESS}`} />
				</Detail>
				<p className="text-[13px] text-muted-foreground">
					{t("The command shows the user name and password to enter.")}
				</p>
			</section>
			<section className="space-y-3">
				<h3 className="font-medium">{t("As a folder")}</h3>
				<Detail label={t("Command")}>
					<Copy value={mount} />
				</Detail>
				<p className="text-[13px] text-muted-foreground">
					{t("Needs sshfs. The folder stays until the command is stopped.")}
				</p>
			</section>
		</div>
	);
}
