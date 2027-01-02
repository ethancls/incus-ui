// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** Stands for the browser's upload request: the test says how far it is and what Incus answers. */
export class FakeUpload {
	static sent: FakeUpload[] = [];
	upload: { onprogress?(event: object): void } = {};
	onload?: () => void;
	onerror?: () => void;
	onabort?: () => void;
	onloadend?: () => void;
	status = 0;
	responseText = "";
	withCredentials = false;
	url = "";
	body?: unknown;
	headers: Record<string, string> = {};
	open(_method: string, url: string) {
		this.url = url;
	}
	setRequestHeader(name: string, value: string) {
		this.headers[name] = value;
	}
	send(body: unknown) {
		this.body = body;
		FakeUpload.sent.push(this);
	}
	progress(loaded: number, total: number) {
		this.upload.onprogress?.({ lengthComputable: true, loaded, total });
	}
	answer(status: number, body: object) {
		this.status = status;
		this.responseText = JSON.stringify(body);
		this.onload?.();
		this.onloadend?.();
	}
	drop() {
		this.onerror?.();
		this.onloadend?.();
	}
	abort() {
		this.onabort?.();
		this.onloadend?.();
	}
}
