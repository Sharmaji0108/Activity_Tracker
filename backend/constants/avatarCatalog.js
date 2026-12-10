/**
 * Canonical Permanent Avatar Catalog Registry (Backend Validation)
 *
 * CRITICAL PERMANENT ID RULES:
 * 1. Once created, an avatar ID is permanent and immutable.
 * 2. NEVER rename, reuse, replace, or reassign an existing ID to a different asset.
 * 3. Add new avatars ONLY with brand-new unused IDs (e.g., avatar_13, avatar_14, ...).
 * 4. To retire an avatar from the selection UI, set `inGallery: false` while keeping
 *    its entry here so existing users retain their stored avatar without breakage.
 */
const AVATAR_CATALOG_ENTRIES = Object.freeze([
  Object.freeze({ id: "avatar_01", name: "Sunny Classic", inGallery: true }),
  Object.freeze({ id: "avatar_02", name: "Sky Thinker", inGallery: true }),
  Object.freeze({ id: "avatar_03", name: "MintBuilder", inGallery: true }),
  Object.freeze({ id: "avatar_04", name: "Amber Spark", inGallery: true }),
  Object.freeze({ id: "avatar_05", name: "Violet Coder", inGallery: true }),
  Object.freeze({ id: "avatar_06", name: "Coral Designer", inGallery: true }),
  Object.freeze({ id: "avatar_07", name: "Teal Strategist", inGallery: true }),
  Object.freeze({ id: "avatar_08", name: "Indigo Lead", inGallery: true }),
  Object.freeze({ id: "avatar_09", name: "Rose Analyst", inGallery: true }),
  Object.freeze({ id: "avatar_10", name: "Emerald Planner", inGallery: true }),
  Object.freeze({ id: "avatar_11", name: "Gold Visionary", inGallery: true }),
  Object.freeze({ id: "avatar_12", name: "Slate Architect", inGallery: true }),
]);

const DEFAULT_AVATAR_ID = "avatar_01";

const ALL_KNOWN_AVATAR_IDS = Object.freeze(
  AVATAR_CATALOG_ENTRIES.map((entry) => entry.id)
);

const ALL_KNOWN_AVATAR_ID_SET = new Set(ALL_KNOWN_AVATAR_IDS);

const SELECTABLE_AVATAR_ID_SET = new Set(
  AVATAR_CATALOG_ENTRIES.filter((entry) => entry.inGallery).map((entry) => entry.id)
);

function isValidStoredAvatarId(avatarId) {
  return typeof avatarId === "string" && ALL_KNOWN_AVATAR_ID_SET.has(avatarId);
}

function isSelectableAvatarId(avatarId) {
  return typeof avatarId === "string" && SELECTABLE_AVATAR_ID_SET.has(avatarId);
}

function resolveAvatarId(avatarId) {
  if (isValidStoredAvatarId(avatarId)) {
    return avatarId;
  }
  return DEFAULT_AVATAR_ID;
}

module.exports = {
  AVATAR_CATALOG_ENTRIES,
  DEFAULT_AVATAR_ID,
  ALL_KNOWN_AVATAR_IDS,
  isValidStoredAvatarId,
  isSelectableAvatarId,
  resolveAvatarId,
};
