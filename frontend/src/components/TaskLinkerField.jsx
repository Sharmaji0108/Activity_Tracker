import { useEffect, useRef, useState } from "react";
import { useApolloClient } from "@apollo/client";
import { Loader2, Search, X } from "lucide-react";
import { SEARCH_WORK_ITEMS_QUERY } from "../graphql/queries";

const ENTITY_META_MAP = {
  TASK: {
    badgeLabel: "TASK",
    chipPrefix: "TASK",
    badgeClass: "notes-entity-badge--task",
    chipClass: "notes-linked-chip--task",
  },
  DAILY_WORK: {
    badgeLabel: "DAILY",
    chipPrefix: "DAILY WORK",
    badgeClass: "notes-entity-badge--work",
    chipClass: "notes-linked-chip--work",
  },
};

function getCompositeKey(item) {
  return `${item.entityType || "TASK"}:${item.id}`;
}

function formatWorkDate(dateValue) {
  if (!dateValue) {
    return "";
  }
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export default function TaskLinkerField({
  selectedItems = [],
  onChange,
  disabled = false,
  idPrefix = "work-linker",
}) {
  const client = useApolloClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const containerRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    requestIdRef.current += 1;
    const currentRequestId = requestIdRef.current;

    if (!trimmed) {
      setResults([]);
      setLoading(false);
      setErrorMsg("");
      setHasSearched(false);
      return undefined;
    }

    setLoading(true);
    setErrorMsg("");
    setIsOpen(true);

    const timer = setTimeout(async () => {
      try {
        const { data } = await client.query({
          query: SEARCH_WORK_ITEMS_QUERY,
          variables: { search: trimmed },
          fetchPolicy: "network-only",
        });

        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        const fetched = Array.isArray(data?.searchWorkItems)
          ? data.searchWorkItems
          : [];
        setResults(fetched);
        setHasSearched(true);
        setErrorMsg("");
      } catch (err) {
        if (currentRequestId !== requestIdRef.current) {
          return;
        }
        setResults([]);
        setHasSearched(true);
        setErrorMsg(
          err?.message || "Failed to search tasks or daily work. Please try again."
        );
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchTerm, client]);

  const selectedKeys = new Set(selectedItems.map(getCompositeKey));

  const toggleItemSelection = (item) => {
    if (disabled) {
      return;
    }
    const targetKey = getCompositeKey(item);
    if (selectedKeys.has(targetKey)) {
      onChange(selectedItems.filter((existing) => getCompositeKey(existing) !== targetKey));
      return;
    }
    onChange([...selectedItems, item]);
  };

  const handleRemoveItem = (item) => {
    if (disabled) {
      return;
    }
    const targetKey = getCompositeKey(item);
    onChange(selectedItems.filter((existing) => getCompositeKey(existing) !== targetKey));
  };

  const showDropdown =
    isOpen && Boolean(searchTerm.trim()) && (loading || hasSearched || Boolean(errorMsg));

  return (
    <div className="notes-task-linker" ref={containerRef}>
      <div className="notes-task-search-wrap">
        <Search size={14} className="notes-task-search-icon" aria-hidden="true" />
        <input
          id={`${idPrefix}-input`}
          type="text"
          className="notes-task-search-input"
          placeholder="Search tasks or daily work..."
          value={searchTerm}
          disabled={disabled}
          onFocus={() => {
            if (searchTerm.trim()) {
              setIsOpen(true);
            }
          }}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setIsOpen(false);
            }
          }}
          aria-label="Search tasks or daily work"
          aria-expanded={showDropdown}
          autoComplete="off"
        />
        {searchTerm && (
          <button
            type="button"
            className="notes-task-search-clear"
            onClick={() => {
              setSearchTerm("");
              setResults([]);
              setErrorMsg("");
              setHasSearched(false);
              setIsOpen(false);
            }}
            aria-label="Clear search"
            disabled={disabled}
          >
            <X size={13} />
          </button>
        )}

        {showDropdown && (
          <div className="notes-task-dropdown" role="listbox" aria-multiselectable="true">
            {loading ? (
              <div className="notes-task-dropdown-state">
                <Loader2 size={14} className="spin-icon" />
                <span>Searching tasks & daily work...</span>
              </div>
            ) : errorMsg ? (
              <div className="notes-task-dropdown-state notes-task-dropdown-state--error">
                {errorMsg}
              </div>
            ) : results.length === 0 ? (
              <div className="notes-task-dropdown-state">
                No matching tasks or daily work found
              </div>
            ) : (
              results.map((item) => {
                const compositeKey = getCompositeKey(item);
                const isSelected = selectedKeys.has(compositeKey);
                const entityMeta = ENTITY_META_MAP[item.entityType] || ENTITY_META_MAP.TASK;
                const workDateLabel =
                  item.entityType === "DAILY_WORK" ? formatWorkDate(item.date) : "";

                return (
                  <button
                    key={compositeKey}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`notes-task-option ${isSelected ? "is-selected" : ""}`}
                    onClick={() => toggleItemSelection(item)}
                  >
                    <span className={`notes-entity-badge ${entityMeta.badgeClass}`}>
                      {entityMeta.badgeLabel}
                    </span>
                    <span className="notes-task-option-title" title={item.title}>
                      {item.title}
                    </span>
                    {workDateLabel && (
                      <span className="notes-work-date-pill">{workDateLabel}</span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {selectedItems.length > 0 && (
        <div className="notes-linked-chips" aria-label="Selected tasks and daily work">
          {selectedItems.map((item) => {
            const compositeKey = getCompositeKey(item);
            const entityMeta = ENTITY_META_MAP[item.entityType] || ENTITY_META_MAP.TASK;

            return (
              <span
                key={compositeKey}
                className={`notes-linked-chip ${entityMeta.chipClass}`}
                title={`${entityMeta.chipPrefix}: ${item.title}`}
              >
                <span className="notes-linked-chip-type">{entityMeta.chipPrefix}:</span>
                <span className="notes-linked-chip-title">{item.title}</span>
                <button
                  type="button"
                  className="notes-linked-chip-remove"
                  onClick={() => handleRemoveItem(item)}
                  disabled={disabled}
                  aria-label={`Unlink ${entityMeta.chipPrefix} ${item.title}`}
                  title="Remove link"
                >
                  <X size={12} />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
