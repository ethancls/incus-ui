// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

// At most seven letters each, so a name also fits a network's 15 characters.
const adjectives =
	"amber bold brave bright calm clever cosmic crisp deep eager fair fast fluffy gentle golden happy hidden humble icy jolly keen kind light lively lucky lunar mellow merry mighty misty noble polar proud quick quiet rapid royal shiny silent silver smooth snowy solar steady sunny swift tidy vivid warm wild wise witty".split(
		" ",
	);
const nouns =
	"badger beaver bison comet condor coral crane delta dune eagle ember falcon fjord forest fox gecko glacier harbor hawk heron island koala lagoon lemur lynx maple marlin meadow meteor moose nebula otter owl panda pebble pine planet puffin quartz raven reef river robin salmon seal sparrow spruce tiger toucan tundra walrus willow wolf yak".split(
		" ",
	);

const pick = (words: string[]) =>
	words[Math.floor(Math.random() * words.length)];

/** A name such as brave-otter, valid for every kind of Incus object. */
export const randomName = () => `${pick(adjectives)}-${pick(nouns)}`;

/** Names that say whose snapshot or backup it is, such as web-brave-otter. */
export const nameAfter = (owner: string) => () => `${owner}-${randomName()}`;

/** A file name with the owner in front, once. */
export const archiveName = (owner: string, name: string) =>
	name.startsWith(`${owner}-`) ? name : `${owner}-${name}`;
