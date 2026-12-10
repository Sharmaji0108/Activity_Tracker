import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { FileText, Plus } from "lucide-react";
import {
  CREATE_NOTE_MUTATION,
  UPDATE_NOTE_MUTATION,
} from "../graphql/mutations";
import { GET_NOTES_BY_ENTITY_QUERY } from "../graphql/queries";
import NoteEditModal from "./NoteEditModal";

export default function EntityNotesModal({ target, onClose }) {
  const [activeNoteModal, setActiveNoteModal] = useState(null);
  const [modalError, setModalError] = useState("");

  useEffect(() => {
    setActiveNoteModal(null);
    setModalError("");
  }, [target?.id, target?.entityType]);

  useEffect(() => {
    if (!target || Boolean(activeNoteModal)) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [target, activeNoteModal, onClose]);

  const {
    data,
    loading,
    error,
    refetch,
  } = useQuery(GET_NOTES_BY_ENTITY_QUERY, {
    variables: target
      ? { entityType: target.entityType, entityId: target.id }
      : { entityType: "TASK", entityId: "" },
    skip: !target,
    fetchPolicy: "network-only",
  });

  const [createNote, { loading: creatingNote }] = useMutation(
    CREATE_NOTE_MUTATION,
    {
      refetchQueries: ["Notes", "ArchivedNotes"],
      awaitRefetchQueries: true,
    }
  );

  const [updateNote, { loading: updatingNote }] = useMutation(
    UPDATE_NOTE_MUTATION,
    {
      refetchQueries: ["Notes", "ArchivedNotes"],
      awaitRefetchQueries: true,
    }
  );

  if (!target) {
    return null;
  }

  const isTask = target.entityType === "TASK";
  const headingText = isTask ? "Task Notes" : "Daily Work Notes";
  const contextLabel = isTask ? "Task" : "Daily Work";
  const notes = data?.getNotesByEntity || [];
  const isSavingNote = creatingNote || updatingNote;

  const handleOpenAddNewNote = () => {
    setModalError("");
    setActiveNoteModal({
      title: "",
      content: "",
      color: "#ffffff",
      isPinned: false,
      labels: [],
      linkedEntities: [
        {
          id: target.id,
          entityType: target.entityType,
          title: target.title,
          status: target.status || null,
          date: target.date || null,
        },
      ],
    });
  };

  const handleSaveNote = async (input) => {
    if (!activeNoteModal || isSavingNote) {
      return;
    }
    setModalError("");

    try {
      if (activeNoteModal.id) {
        await updateNote({
          variables: {
            noteId: activeNoteModal.id,
            input,
          },
        });
      } else {
        await createNote({
          variables: {
            input,
          },
        });
      }

      await refetch();
      setActiveNoteModal(null);
    } catch (err) {
      const msg =
        err?.graphQLErrors?.[0]?.message ||
        err?.message ||
        "Failed to save note. Please try again.";
      setModalError(msg);
    }
  };

  return (
    <>
      <div
        className="db-modal-backdrop"
        role="presentation"
        onClick={() => {
          if (!activeNoteModal) {
            onClose();
          }
        }}
      >
        <div
          className="db-modal entity-notes-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="entity-notes-modal-title"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="db-modal-header">
            <div className="entity-notes-header-title-wrap">
              <h3 id="entity-notes-modal-title">{headingText}</h3>
              <p className="entity-notes-context" title={target.title}>
                <span className="entity-notes-context-label">{contextLabel}:</span>{" "}
                <span className="entity-notes-context-value">{target.title}</span>
              </p>
            </div>
            <button
              type="button"
              className="db-modal-close"
              onClick={onClose}
              aria-label="Close modal"
            >
              ✕
            </button>
          </div>

          <div className="db-modal-body entity-notes-body">
            {loading && !notes.length ? (
              <div className="db-state-box entity-notes-state">
                <div className="spinner" aria-hidden="true" />
                <span>Loading notes...</span>
              </div>
            ) : error ? (
              <div className="alert-error" role="alert">
                {error.graphQLErrors?.[0]?.message ||
                  "Unable to load linked notes. Please try again."}
              </div>
            ) : notes.length === 0 ? (
              <div className="entity-notes-empty">
                No notes linked to this {isTask ? "task" : "daily work record"} yet.
              </div>
            ) : (
              <ul className="entity-notes-list" aria-label={headingText}>
                {notes.map((note) => {
                  const heading = note.title?.trim() || "Untitled Note";
                  return (
                    <li key={note.id}>
                      <button
                        type="button"
                        className="entity-notes-item"
                        onClick={() => {
                          setModalError("");
                          setActiveNoteModal(note);
                        }}
                      >
                        <FileText
                          size={15}
                          className="entity-notes-item-icon"
                          aria-hidden="true"
                        />
                        <span className="entity-notes-item-title">{heading}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="db-modal-footer entity-notes-footer">
            <button
              type="button"
              className="db-btn db-btn-primary"
              onClick={handleOpenAddNewNote}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add New Note</span>
            </button>
            <button
              type="button"
              className="db-btn db-btn-secondary"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>

      <NoteEditModal
        note={activeNoteModal}
        loading={isSavingNote}
        errorMessage={modalError}
        onClose={() => {
          if (!isSavingNote) {
            setActiveNoteModal(null);
            setModalError("");
          }
        }}
        onSave={handleSaveNote}
      />
    </>
  );
}
