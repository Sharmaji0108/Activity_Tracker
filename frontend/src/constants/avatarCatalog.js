import avatar01 from "../assets/avatars/avatar-01.svg";
import avatar02 from "../assets/avatars/avatar-02.svg";
import avatar03 from "../assets/avatars/avatar-03.svg";
import avatar04 from "../assets/avatars/avatar-04.svg";
import avatar05 from "../assets/avatars/avatar-05.svg";
import avatar06 from "../assets/avatars/avatar-06.svg";
import avatar07 from "../assets/avatars/avatar-07.svg";
import avatar08 from "../assets/avatars/avatar-08.svg";
import avatar09 from "../assets/avatars/avatar-09.svg";
import avatar10 from "../assets/avatars/avatar-10.svg";
import avatar11 from "../assets/avatars/avatar-11.svg";
import avatar12 from "../assets/avatars/avatar-12.svg";

/**
 * Centralized Permanent Avatar Catalog
 *
 * CRITICAL PERMANENT ID RULES:
 * - Each avatar has a permanent immutable string ID (never array index).
 * - Never rename, reuse, replace, or reassign an existing ID to another image.
 * - To add new avatars, append entries with brand-new unused IDs (e.g. avatar_13).
 * - To remove an avatar from the selection gallery, set `inGallery: false`;
 *   keep the entry in AVATAR_CATALOG so existing users continue seeing their avatar.
 */
export const AVATAR_CATALOG = Object.freeze([
  Object.freeze({ id: "avatar_01", image: avatar01, name: "Sunny Classic", inGallery: true }),
  Object.freeze({ id: "avatar_02", image: avatar02, name: "Sky Thinker", inGallery: true }),
  Object.freeze({ id: "avatar_03", image: avatar03, name: "Mint Builder", inGallery: true }),
  Object.freeze({ id: "avatar_04", image: avatar04, name: "Amber Spark", inGallery: true }),
  Object.freeze({ id: "avatar_05", image: avatar05, name: "Violet Coder", inGallery: true }),
  Object.freeze({ id: "avatar_06", image: avatar06, name: "Coral Designer", inGallery: true }),
  Object.freeze({ id: "avatar_07", image: avatar07, name: "Teal Strategist", inGallery: true }),
  Object.freeze({ id: "avatar_08", image: avatar08, name: "Indigo Lead", inGallery: true }),
  Object.freeze({ id: "avatar_09", image: avatar09, name: "Rose Analyst", inGallery: true }),
  Object.freeze({ id: "avatar_10", image: avatar10, name: "Emerald Planner", inGallery: true }),
  Object.freeze({ id: "avatar_11", image: avatar11, name: "Gold Visionary", inGallery: true }),
  Object.freeze({ id: "avatar_12", image: avatar12, name: "Slate Architect", inGallery: true }),
]);

export const DEFAULT_AVATAR_ID = "avatar_01";

export const AVATAR_BY_ID = Object.freeze(
  Object.fromEntries(AVATAR_CATALOG.map((avatar) => [avatar.id, avatar]))
);

export const SELECTABLE_AVATARS = Object.freeze(
  AVATAR_CATALOG.filter((avatar) => avatar.inGallery)
);

export function isValidAvatarId(avatarId) {
  return typeof avatarId === "string" && Object.prototype.hasOwnProperty.call(AVATAR_BY_ID, avatarId);
}

export function getAvatarById(avatarId) {
  if (!isValidAvatarId(avatarId)) {
    return null;
  }
  return AVATAR_BY_ID[avatarId];
}

export function resolveUserAvatar(avatarId) {
  return getAvatarById(avatarId) || AVATAR_BY_ID[DEFAULT_AVATAR_ID];
}
