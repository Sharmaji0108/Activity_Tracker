import { formatShortDate } from "../utils/dashboardHelpers";

export function SummaryStatCard({ title, value, description, loading, hasError, icon }) {
  return (
    <article className="db-stat-card">
      <div className="db-stat-top">
        <span className="db-stat-label">{title}</span>
        <span className="db-stat-icon" aria-hidden="true">
          {icon}
        </span>
      </div>

      {loading ? (
        <div className="db-stat-skeleton" aria-label={`Loading ${title}`} />
      ) : (
        <div className="db-stat-value">{hasError ? "—" : value}</div>
      )}

      {description ? <p className="db-stat-desc">{description}</p> : null}
    </article>
  );
}

export function DailyWorkSummarySection({
  firstCard,
  secondCard,
  totalLabel = "Total Daily Work Entries",
  totalValue,
  todayValue,
  loading = false,
  hasError = false,
}) {
  const cards = [
    firstCard || {
      label: totalLabel,
      sub: "All recorded daily work entries",
      value: totalValue,
      loading,
      hasError,
    },
    secondCard || {
      label: "Entries Submitted Today",
      sub: "Entries with work date set to today",
      value: todayValue,
      loading,
      hasError,
    },
  ];

  return (
    <section className="db-section-card db-section-gap" aria-label="Daily Work Summary">
      <div className="db-section-header">
        <h3>Daily Work Summary</h3>
        <span className="db-section-badge">Based on Work Date</span>
      </div>

      <div className="db-daily-summary-grid">
        {cards.map((card) => (
          <div key={card.label} className="db-summary-tile">
            <span className="db-summary-tile-label">{card.label}</span>
            {card.loading ? (
              <div
                className="db-stat-skeleton"
                aria-label={`Loading ${card.label}`}
              />
            ) : (
              <strong className="db-summary-tile-value">
                {card.hasError ? "—" : card.value}
              </strong>
            )}
            <p className="db-summary-tile-sub">{card.sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function RecentActivitySection({
  title,
  items,
  loading,
  errorMessage,
  onRetry,
  emptyTitle,
  emptyDescription,
  showEmployeeName,
}) {
  return (
    <section className="db-section-card" aria-label={title}>
      <div className="db-section-header">
        <h3>{title}</h3>
        <span className="db-section-badge">
          {loading ? "Loading..." : `${items.length} recent`}
        </span>
      </div>

      {loading ? (
        <div className="db-state-box">
          <div className="spinner" aria-hidden="true" />
          <span>Loading recent activity...</span>
        </div>
      ) : errorMessage ? (
        <div className="db-alert-error" role="alert">
          <div>
            <strong>Unable to load recent activity</strong>
            <p>{errorMessage}</p>
          </div>
          <button
            type="button"
            className="db-btn db-btn-secondary"
            onClick={onRetry}
          >
            Try Again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="db-empty-state">
          <div className="db-empty-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </div>
          <h4>{emptyTitle}</h4>
          <p>{emptyDescription}</p>
        </div>
      ) : (
        <ul className="db-activity-list">
          {items.map((item) => (
            <li key={item.id} className="db-activity-item">
              <div className="db-activity-main">
                <div className="db-activity-badges">
                  <span
                    className={`db-activity-kind ${
                      item.kind === "TASK"
                        ? "db-activity-kind--task"
                        : "db-activity-kind--work"
                    }`}
                  >
                    {item.kind === "TASK" ? "Task" : "Daily Work"}
                  </span>

                  {item.kind === "TASK" ? (
                    <span className="db-role-pill">{item.status}</span>
                  ) : (
                    <span className="db-role-pill">
                      Work Date: {formatShortDate(item.workDate, true)}
                    </span>
                  )}
                </div>

                <h4 className="db-activity-title">{item.title}</h4>
                <p className="db-activity-desc">{item.description}</p>
              </div>

              <div className="db-activity-meta">
                {showEmployeeName && (
                  <span className="db-activity-person">
                    {item.employeeName}
                  </span>
                )}
                <span className="db-activity-date">
                  Created {formatShortDate(item.createdAt)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
