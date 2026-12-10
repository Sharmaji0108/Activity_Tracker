import { resolveUserAvatar } from "../constants/avatarCatalog";

const SIZE_CLASS_MAP = {
  sm: "db-avatar--sm",
  md: "",
  lg: "db-avatar--lg",
  xl: "db-avatar--xl",
};

export default function UserAvatar({
  user = null,
  avatarId = null,
  size = "md",
  className = "",
  alt = "",
}) {
  const resolved = resolveUserAvatar(avatarId ?? user?.avatarId);
  const sizeClass = SIZE_CLASS_MAP[size] || "";
  const label = alt || (user?.name ? `${user.name} profile image` : "Profile image");

  return (
    <div
      className={`db-avatar db-avatar--image ${sizeClass} ${className}`.trim()}
      title={user?.name || undefined}
    >
      <img
        src={resolved.image}
        alt={label}
        className="db-avatar-img"
        loading="lazy"
      />
    </div>
  );
}
