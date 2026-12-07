import { getUserInitials } from "../components/Navbar";
import { useAuth } from "../context/AuthContext";

export default function Profile() {
  const { user, role } = useAuth();

  return (
    <section className="db-section-card" aria-label="User Profile">
      <div className="db-section-header">
        <h3>Profile</h3>
        <span className="db-section-badge">{user?.status || "ACTIVE"}</span>
      </div>

      <div className="db-profile-header">
        <div className="db-avatar db-avatar--lg" aria-hidden="true">
          {getUserInitials(user?.name)}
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
  );
}
