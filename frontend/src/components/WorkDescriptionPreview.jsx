import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCheck, Eye, X } from "lucide-react";

const DEFAULT_PREVIEW_LIMIT = 50;

export function buildDescriptionPreview(description, maxLength = DEFAULT_PREVIEW_LIMIT) {
  if (typeof description !== "string" || !description.trim()) {
    return "";
  }

  const normalized = description.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength).trimEnd()}...`;
}

export default function WorkDescriptionPreview({
  description,
  maxLength = DEFAULT_PREVIEW_LIMIT,
  seen = false,
  showSeenIndicator = false,
  onView,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();

  const fullDescription =
    typeof description === "string"
      ? description
      : description == null
      ? ""
      : String(description);
  const hasContent = Boolean(fullDescription.trim());
  const previewText = buildDescriptionPreview(fullDescription, maxLength);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <>
      <div className="db-work-desc-preview">
        <span
          className={`db-work-desc-text ${
            !hasContent ? "db-work-desc-text--empty" : ""
          }`}
        >
          {hasContent ? previewText : "—"}
        </span>

        {showSeenIndicator && (
          <span className="db-work-desc-seen-slot" aria-hidden="true">
            {seen ? (
              <CheckCheck
                size={13}
                strokeWidth={2.2}
                className="db-work-desc-seen-icon"
                aria-hidden="true"
              />
            ) : null}
          </span>
        )}

        <button
          type="button"
          className="db-work-desc-eye-btn"
          title="View Full Description"
          aria-label="View Full Description"
          onClick={() => {
            setIsOpen(true);
            if (typeof onView === "function") {
              onView();
            }
          }}
        >
          <Eye size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="db-modal-backdrop"
            role="presentation"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="db-modal db-modal--wide"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="db-modal-header">
                <div>
                  <h3 id={titleId}>Work Description</h3>
                </div>

                <button
                  type="button"
                  className="db-modal-close db-modal-close--icon"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close"
                  title="Close"
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              <div className="db-modal-body db-work-desc-modal-body">
                {hasContent ? (
                  <p className="db-work-desc-full">{fullDescription}</p>
                ) : (
                  <p className="db-work-desc-empty-modal">
                    No work description provided.
                  </p>
                )}
              </div>

              <div className="db-modal-footer">
                <button
                  type="button"
                  className="db-btn db-btn-secondary"
                  onClick={() => setIsOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
