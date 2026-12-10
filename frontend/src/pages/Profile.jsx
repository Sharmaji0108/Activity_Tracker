import { useEffect, useState } from "react";
import { useMutation } from "@apollo/client";
import { Camera, Check } from "lucide-react";
import UserAvatar from "../components/UserAvatar";
import {
  DEFAULT_AVATAR_ID,
  SELECTABLE_AVATARS,
} from "../constants/avatarCatalog";
import { useAuth } from "../context/AuthContext";
import { UPDATE_MY_AVATAR_MUTATION } from "../graphql/mutations";

export default function Profile() {
  const { user, role, updateUser } = useAuth();
  const savedAvatarId = user?.avatarId || DEFAULT_AVATAR_ID;

  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [draftAvatarId, setDraftAvatarId] = useState(savedAvatarId);
  const [modalError, setModalError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const [updateMyAvatar, { loading: savingAvatar }] = useMutation(
    UPDATE_MY_AVATAR_MUTATION,
    {
      refetchQueries: ["Me", "Users", "Employees", "Tasks", "DailyWorkEntries"],
      awaitRefetchQueries: true,
    }
  );

  useEffect(() => {
    if (!isGalleryOpen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !savingAvatar) {
        setIsGalleryOpen(false);
        setModalError("");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isGalleryOpen, savingAvatar]);

  const handleOpenGallery = () => {
    setDraftAvatarId(savedAvatarId);
    setModalError("");
    setFeedback({ type: "", message: "" });
    setIsGalleryOpen(true);
  };

  const handleCancelGallery = () => {
    if (savingAvatar) {
      return;
    }
    setIsGalleryOpen(false);
    setModalError("");
    setDraftAvatarId(savedAvatarId);
  };

  const handleSaveAvatar = async () => {
    if (savingAvatar) {
      return;
    }

    if (draftAvatarId === savedAvatarId) {
      setIsGalleryOpen(false);
      return;
    }

    setModalError("");
    setFeedback({ type: "", message: "" });
    try {
      const { data } = await updateMyAvatar({
        variables: { avatarId: draftAvatarId },
      });
      if (data?.updateMyAvatar) {
        updateUser(data.updateMyAvatar);
        setIsGalleryOpen(false);
        setFeedback({
          type: "success",
          message: "Profile avatar updated.",
        });
      }
    } catch (err) {
      const msg =
        err?.graphQLErrors?.[0]?.message ||
        err?.message ||
        "Failed to update avatar. Please try again.";
      setModalError(msg);
    }
  };

  return (
    <>
      <section className="db-section-card" aria-label="User Profile">
        <div className="db-section-header">
          <h3>Profile</h3>
          <span className="db-section-badge">{user?.status || "ACTIVE"}</span>
        </div>

        {feedback.message && (
          <div
            className={`db-alert ${
              feedback.type === "error" ? "db-alert--error" : "db-alert--success"
            }`}
            role={feedback.type === "error" ? "alert" : "status"}
            style={{ marginBottom: "18px" }}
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

        <div className="db-profile-header">
          <div className="db-profile-avatar-wrap">
            <UserAvatar user={user} size="lg" />
            <button
              type="button"
              className="db-profile-camera-btn"
              onClick={handleOpenGallery}
              aria-label="Change profile image"
              title="Change profile image"
            >
              <Camera size={13} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>

          <div>
            <h4 style={{ margin: "0 0 4px", fontSize: "18px", color: "#0f172a" }}>
              {user?.name}
            </h4>
            <p style={{ margin: 0, fontSize: "13.5px", color: "#64748b" }}>
              {user?.email}
            </p>
          </div>
        </div>

        <div className="db-profile-grid">
          <div className="db-profile-field">
            <span>Full Name</span>
            <strong>{user?.name}</strong>
          </div>

          <div className="db-profile-field">
            <span>Email Address</span>
            <strong>{user?.email}</strong>
          </div>

          <div className="db-profile-field">
            <span>Role</span>
            <strong>{role}</strong>
          </div>

          <div className="db-profile-field">
            <span>Account Status</span>
            <strong>{user?.status || "ACTIVE"}</strong>
          </div>
        </div>
      </section>

      {isGalleryOpen && (
        <div
          className="db-modal-backdrop"
          role="presentation"
          onClick={handleCancelGallery}
        >
          <div
            className="db-modal avatar-picker-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-picker-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="db-modal-header">
              <h3 id="avatar-picker-title">Select Profile Image</h3>
              <button
                type="button"
                className="db-modal-close"
                onClick={handleCancelGallery}
                disabled={savingAvatar}
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <div className="db-modal-body">
              {modalError && (
                <div className="alert-error" role="alert" style={{ marginBottom: "14px" }}>
                  {modalError}
                </div>
              )}

              <div
                className="avatar-gallery-grid"
                role="radiogroup"
                aria-label="Profile image options"
              >
                {SELECTABLE_AVATARS.map((avatar, idx) => {
                  const isSelected = draftAvatarId === avatar.id;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={`Profile character option ${idx + 1}`}
                      className={`avatar-gallery-item ${isSelected ? "is-selected" : ""}`}
                      onClick={() => {
                        setModalError("");
                        setDraftAvatarId(avatar.id);
                      }}
                      disabled={savingAvatar}
                    >
                      <div className="avatar-gallery-thumb-wrap">
                        <img
                          src={avatar.image}
                          alt=""
                          className="avatar-gallery-thumb"
                        />
                        {isSelected && (
                          <span className="avatar-gallery-check" aria-hidden="true">
                            <Check size={12} strokeWidth={2.7} />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="db-modal-footer">
              <button
                type="button"
                className="db-btn db-btn-secondary"
                onClick={handleCancelGallery}
                disabled={savingAvatar}
              >
                Cancel
              </button>
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={handleSaveAvatar}
                disabled={savingAvatar}
              >
                {savingAvatar ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
