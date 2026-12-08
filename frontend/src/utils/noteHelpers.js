export const NOTE_COLORS = [
  { value: "#ffffff", label: "White", border: "#e2e8f0" },
  { value: "#fef9c3", label: "Light yellow", border: "#facc15" },
  { value: "#dcfce7", label: "Light green", border: "#86efac" },
  { value: "#dbeafe", label: "Light blue", border: "#93c5fd" },
  { value: "#fce7f3", label: "Light pink", border: "#f9a8d4" },
  { value: "#f3e8ff", label: "Light purple", border: "#d8b4fe" },
];

export const PRESET_NOTE_LABELS = [
  "Personal",
  "Work",
  "Ideas",
  "Study",
  "Important",
];

export function getNoteColorMeta(colorValue) {
  const normalized = typeof colorValue === "string" ? colorValue.toLowerCase() : "";
  return (
    NOTE_COLORS.find((item) => item.value === normalized) || NOTE_COLORS[0]
  );
}

export function formatNoteTimestamp(isoString) {
  if (!isoString) {
    return "";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
