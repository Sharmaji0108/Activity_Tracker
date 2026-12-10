import { useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, Link2, Plus, StickyNote, Unlink } from "lucide-react";
import LinkExistingNotesModal from "../components/LinkExistingNotesModal";
import NoteEditModal from "../components/NoteEditModal";
import UserAvatar from "../components/UserAvatar";
import { useAuth } from "../context/AuthContext";
import {
  CREATE_NOTE_MUTATION,
  UNLINK_NOTE_FROM_TASK_MUTATION,
  UPDATE_NOTE_MUTATION,
  UPDATE_TASK_STATUS_MUTATION,
} from "../graphql/mutations";
import { GET_NOTES_BY_TASK_QUERY, TASK_DETAILS_QUERY } from "../graphql/queries";
import { formatNoteTimestamp, getNoteColorMeta } from "../utils/noteHelpers";

const PRIORITY_BADGES = {
  HIGH: { label: "High Priority", className: "db-badge db-badge--danger" },
  MEDIUM: { label: "Medium Priority", className: "db-badge db-badge--warning" },
  LOW: { label: "Low Priority", className: "db-badge db-badge--neutral" },
};

function formatDate(iso) {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getPreviewText(content, maxLen = 140) {
  if (!content || typeof content !== "string") {
    return "";
  }
  const clean = content.trim();
  if (clean.length <= maxLen) {
    return clean;
  }
  return `${clean.slice(0, maxLen).trimEnd()}...`;
}

export default function TaskDetails() {
  const { taskId } = useParams();
  const { user } = useAuth();
  const tasksBasePath = user?.role === "ADMIN" ? "/admin/tasks" : "/employee/tasks";

  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [showLinkExistingModal, setShowLinkExistingModal] = useState(false);
  const [activeNoteModal, setActiveNoteModal] = useState(null);
  const [noteModalError, setNoteModalError] = useState("");
  const [unlinkingNoteId, setUnlinkingNoteId] = useState(null);

  const {
    data: taskData,
    loading: taskLoading,
    error: taskError,
    refetch: refetchTask,
  } = useQuery(TASK_DETAILS_QUERY, {
    variables: { taskId },
    fetchPolicy: "cache-and-network",
  });

  const {
    data: notesData,
    loading: notesLoading,
    error: notesError,
    refetch: refetchLinkedNotes,
  } = useQuery(GET_NOTES_BY_TASK_QUERY, {
    variables: { taskId },
    fetchPolicy: "cache-and-network",
  });

  const [updateTaskStatus, { loading: updatingStatus }] = useMutation(
    UPDATE_TASK_STATUS_MUTATION,
    {
      refetchQueries: ["Tasks", "TaskDetails"],
      awaitRefetchQueries: true,
    }
  );

  const [createNote, { loading: creatingNote }] = useMutation(
    CREATE_NOTE_MUTATION,
    {
      refetchQueries: ["GetNotesByTask", "Notes"],
      awaitRefetchQueries: true,
    }
  );

  const [updateNote, { loading: updatingNote }] = useMutation(
    UPDATE_NOTE_MUTATION,
    {
      refetchQueries: ["GetNotesByTask", "Notes", "ArchivedNotes"],
      awaitRefetchQueries: true,
    }
  );

  const [unlinkNoteFromTask] = useMutation(UNLINK_NOTE_FROM_TASK_MUTATION, {
    refetchQueries: ["GetNotesByTask", "Notes", "ArchivedNotes"],
    awaitRefetchQueries: true,
  });

  const task = taskData?.task || null;
  const relatedNotes = notesData?.getNotesByTask || [];

  const handleStatusChange = async (nextStatus) => {
    if (!task || updatingStatus || nextStatus === task.status) {
      return;
    }
    setFeedback({ type: "", message: "" });
    try {
      await updateTaskStatus({
        variables: { taskId: task.id, status: nextStatus },
      });
      await refetchTask();
      setFeedback({ type: "success", message: "Task status updated." });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err?.graphQLErrors?.[0]?.message ||
          err?.message ||
          "Failed to update task status.",
      });
    }
  };

  const handleOpenCreateNote = () => {
    if (!task) {
      return;
    }
    setNoteModalError("");
    setActiveNoteModal({
      title: "",
      content: "",
      color: "#ffffff",
      isPinned: false,
      labels: [],
      linkedTasks: [{ id: task.id, title: task.title, status: task.status }],
    });
  };

  const handleSaveNoteModal = async (input) => {
    if (!activeNoteModal) {
      return;
    }
    setNoteModalError("");
    setFeedback({ type: "", message: "" });

    try {
      if (activeNoteModal.id) {
        await updateNote({
          variables: {
            noteId: activeNoteModal.id,
            input,
          },
        });
        setFeedback({ type: "success", message: "Note updated." });
      } else {
        await createNote({
          variables: {
            input,
          },
        });
        setFeedback({ type: "success", message: "Note created and linked to task." });
      }
      await refetchLinkedNotes();
      setActiveNoteModal(null);
    } catch (err) {
      setNoteModalError(
        err?.graphQLErrors?.[0]?.message ||
          err?.message ||
          "Failed to save note."
      );
    }
  };

  const handleUnlinkNote = async (note) => {
    if (!task || unlinkingNoteId === note.id) {
      return;
    }
    setUnlinkingNoteId(note.id);
    setFeedback({ type: "", message: "" });
    try {
      await unlinkNoteFromTask({
        variables: {
          noteId: note.id,
          taskId: task.id,
        },
      });
      await refetchLinkedNotes();
      setFeedback({
        type: "success",
        message: "Note unlinked from task. The note itself remains in your Notes.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err?.graphQLErrors?.[0]?.message ||
          err?.message ||
          "Failed to unlink note.",
      });
    } finally {
      setUnlinkingNoteId(null);
    }
  };

  if (taskLoading && !task) {
    return (
      <div className="db-card">
        <div className="db-empty">Loading task details...</div>
      </div>
    );
  }

  if (taskError && !task) {
    return (
      <div className="db-card">
        <div className="alert-error" role="alert">
          {taskError.graphQLErrors?.[0]?.message ||
            "Unable to load this task or access is denied."}
        </div>
        <div style={{ marginTop: "14px" }}>
          <Link to={tasksBasePath} className="db-btn db-btn-secondary">
            <ArrowLeft size={16} />
            <span>Back to Tasks</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!task) {
    return null;
  }

  const priorityMeta = PRIORITY_BADGES[task.priority] || PRIORITY_BADGES.MEDIUM;
  const isModalBusy = creatingNote || updatingNote;

  return (
    <div className="task-details-page">
      <div className="task-details-top-bar">
        <Link to={tasksBasePath} className="db-btn db-btn-secondary db-btn-sm">
          <ArrowLeft size={15} />
          <span>Back to Tasks</span>
        </Link>
      </div>

      {feedback.message && (
        <div
          className={`db-alert ${
            feedback.type === "error" ? "db-alert--error" : "db-alert--success"
          }`}
          role={feedback.type === "error" ? "alert" : "status"}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="db-alert-dismiss"
            onClick={() => setFeedback({ type: "", message: "" })}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      <section className="db-card task-details-card">
        <div className="task-details-header">
          <div>
            <h2 className="task-details-title">{task.title}</h2>
            <div className="task-details-badges">
              <span className={priorityMeta.className}>{priorityMeta.label}</span>
              <span className="task-details-meta-item">
                <Calendar size={14} />
                Deadline: {formatDate(task.deadline)}
              </span>
            </div>
          </div>

          <div className="task-details-status-control">
            <label htmlFor="task-detail-status" className="notes-meta-label">
              Status
            </label>
            <select
              id="task-detail-status"
              className={`db-status-select db-status-select--${task.status}`}
              value={task.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              disabled={updatingStatus}
            >
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="ON_HOLD">On Hold</option>
            </select>
          </div>
        </div>

        {task.description && (
          <div className="task-details-description">
            <h4>Description</h4>
            <p>{task.description}</p>
          </div>
        )}

        <div className="task-details-meta-grid">
          <div className="task-details-meta-cell">
            <span className="notes-meta-label">Assigned To</span>
            <div className="db-table-user">
              {task.assignedTo && <UserAvatar user={task.assignedTo} size="sm" />}
              <span>{task.assignedTo?.name || "—"}</span>
            </div>
          </div>
          <div className="task-details-meta-cell">
            <span className="notes-meta-label">Created By</span>
            <div className="db-table-user">
              {task.createdBy && <UserAvatar user={task.createdBy} size="sm" />}
              <span>{task.createdBy?.name || "—"}</span>
            </div>
          </div>
          <div className="task-details-meta-cell">
            <span className="notes-meta-label">Created At</span>
            <span>{formatDate(task.createdAt)}</span>
          </div>
          <div className="task-details-meta-cell">
            <span className="notes-meta-label">Last Updated</span>
            <span>{formatDate(task.updatedAt)}</span>
          </div>
        </div>
      </section>

      <section className="db-card task-related-notes-card">
        <div className="db-card-header task-related-notes-header">
          <div>
            <h3>Related Notes ({relatedNotes.length})</h3>
            <p className="db-card-subtitle">
              Your private personal notes linked to this task.
            </p>
          </div>

          <div className="task-related-notes-actions">
            <button
              type="button"
              className="db-btn db-btn-secondary db-btn-sm"
              onClick={() => setShowLinkExistingModal(true)}
            >
              <Link2 size={15} />
              <span>Link Existing Note</span>
            </button>
            <button
              type="button"
              className="db-btn db-btn-primary db-btn-sm"
              onClick={handleOpenCreateNote}
            >
              <Plus size={15} />
              <span>Create New Note</span>
            </button>
          </div>
        </div>

        {notesLoading && !relatedNotes.length ? (
          <div className="db-empty">Loading related notes...</div>
        ) : notesError ? (
          <div className="alert-error" role="alert">
            {notesError.graphQLErrors?.[0]?.message || "Failed to load related notes."}
          </div>
        ) : relatedNotes.length === 0 ? (
          <div className="task-related-notes-empty">
            <StickyNote size={28} strokeWidth={1.6} />
            <p>No personal notes are linked to this task yet.</p>
          </div>
        ) : (
          <div className="task-related-notes-grid">
            {relatedNotes.map((note) => {
              const colorMeta = getNoteColorMeta(note.color);
              const preview = getPreviewText(note.content);
              const isUnlinking = unlinkingNoteId === note.id;

              return (
                <article
                  key={note.id}
                  className="task-related-note-item"
                  style={{
                    backgroundColor: colorMeta.value,
                    borderColor: colorMeta.border,
                  }}
                >
                  <div className="task-related-note-top">
                    <h4 className="task-related-note-title">
                      {note.title?.trim() || "Untitled note"}
                    </h4>
                    <div className="task-related-note-badges">
                      {note.isArchived && (
                        <span className="note-card-label-pill">Archived</span>
                      )}
                      <span className="task-related-note-date">
                        {formatDate(note.createdAt)}
                      </span>
                    </div>
                  </div>

                  {preview && (
                    <p className="task-related-note-preview">{preview}</p>
                  )}

                  {Array.isArray(note.labels) && note.labels.length > 0 && (
                    <div className="note-card-labels">
                      {note.labels.map((lbl) => (
                        <span key={lbl} className="note-card-label-pill">
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="task-related-note-actions">
                    <button
                      type="button"
                      className="db-btn db-btn-secondary db-btn-sm"
                      onClick={() => {
                        setNoteModalError("");
                        setActiveNoteModal(note);
                      }}
                    >
                      View / Open
                    </button>
                    <button
                      type="button"
                      className="db-btn db-btn-danger db-btn-sm"
                      disabled={isUnlinking}
                      onClick={() => handleUnlinkNote(note)}
                    >
                      <Unlink size={14} />
                      <span>{isUnlinking ? "Unlinking..." : "Unlink"}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <LinkExistingNotesModal
        isOpen={showLinkExistingModal}
        task={task}
        linkedNoteIds={relatedNotes.map((n) => n.id)}
        onClose={() => setShowLinkExistingModal(false)}
        onLinked={async (count) => {
          setShowLinkExistingModal(false);
          await refetchLinkedNotes();
          setFeedback({
            type: "success",
            message: `${count} note${count > 1 ? "s" : ""} linked to this task.`,
          });
        }}
      />

      <NoteEditModal
        note={activeNoteModal}
        loading={isModalBusy}
        errorMessage={noteModalError}
        onClose={() => {
          if (!isModalBusy) {
            setActiveNoteModal(null);
            setNoteModalError("");
          }
        }}
        onSave={handleSaveNoteModal}
      />
    </div>
  );
}
