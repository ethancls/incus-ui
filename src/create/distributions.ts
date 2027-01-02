// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** The distributions of the public image server as they write their name, the most used first. */
const names = new Map([
	["debian", "Debian"],
	["ubuntu", "Ubuntu"],
	["alpine", "Alpine"],
	["fedora", "Fedora"],
	["archlinux", "Arch Linux"],
	["rockylinux", "Rocky Linux"],
	["almalinux", "AlmaLinux"],
	["centos", "CentOS"],
	["opensuse", "openSUSE"],
	["nixos", "NixOS"],
	["kali", "Kali"],
	["freebsd", "FreeBSD"],
	["mint", "Mint"],
	["oracle", "Oracle"],
	["amazonlinux", "Amazon Linux"],
	["gentoo", "Gentoo"],
	["voidlinux", "Void"],
	["openwrt", "OpenWrt"],
	["cachyos", "CachyOS"],
	["devuan", "Devuan"],
	["slackware", "Slackware"],
	["netbsd", "NetBSD"],
	["openeuler", "openEuler"],
	["alt", "ALT"],
	["busybox", "BusyBox"],
	["plamo", "Plamo"],
]);
const order = [...names.keys()];

export const distribution = (os: string) => names.get(os.toLowerCase()) ?? os;

/** A distribution the list does not know comes after the others. */
export function rank(os: string) {
	const index = order.indexOf(os.toLowerCase());
	return index < 0 ? order.length : index;
}

/** Debian numbers its next release long before it is ready, so the one before is the current. */
export const previews = (os: string) => (os.toLowerCase() === "debian" ? 1 : 0);
