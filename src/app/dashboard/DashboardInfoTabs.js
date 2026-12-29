// Secondary dashboard tabs split out for readability:
//   - LicencesTab    : read-only drug licences (SELECT only for shop_app)
//   - PharmacistsTab : read-only active & past pharmacists
//   - QrTab          : shop's Counter QR target_url + scan count
//   - TeamTab        : owner-only staff login management (uses server role)
//   - ProfileTab     : owner-editable contact fields + read-only shop identity
"use client";

import QrPreviewIcon from "@/components/QrPreviewIcon";
import { getShopTypeLabel } from "@/lib/schema";
import styles from "./workspace.module.css";

export function LicencesTab({ licences }) {
  return (
    <div className={styles.panel}>
      <h2>
        Drug licences (<code>licences</code> — read-only for <code>shop_app</code>)
      </h2>
      <p className={styles.sub} style={{ marginBottom: "1rem" }}>
        Licence uploads, renewals, and verification are handled by the admin console.
      </p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Form type</th>
              <th>Licence number</th>
              <th>Valid until</th>
              <th>Verification</th>
            </tr>
          </thead>
          <tbody>
            {licences.map((lic) => (
              <tr key={lic.id}>
                <td><strong>Form {lic.form_type}</strong></td>
                <td>{lic.licence_no}</td>
                <td>{lic.valid_until || "—"}</td>
                <td>
                  {lic.verified_at ? (
                    <span className={styles.badgeGreen}>Verified {lic.verified_at}</span>
                  ) : (
                    <span className={styles.badgeAmber}>Pending review</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PharmacistsTab({ pharmacists }) {
  const activeCount = pharmacists.filter((p) => p.active_to === null).length;
  return (
    <div className={styles.panel}>
      <h2>
        Pharmacists (<code>pharmacists</code> — read-only for <code>shop_app</code>)
      </h2>
      <p className={styles.sub} style={{ marginBottom: "1rem" }}>
        Active appointed pharmacists ({activeCount}). Contact admin to update appointments.
      </p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Registration no</th>
              <th>Reg valid until</th>
              <th>Tenure</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {pharmacists.map((ph) => (
              <tr key={ph.id}>
                <td>
                  <strong>{ph.name}</strong>
                  <div className={styles.muted}>Consent: {ph.consent_at}</div>
                </td>
                <td>{ph.registration_no}</td>
                <td>{ph.reg_valid_until || "—"}</td>
                <td>{ph.active_from} → {ph.active_to || "Present"}</td>
                <td>
                  <span className={ph.active_to ? styles.badgeAmber : styles.badgeGreen}>
                    {ph.active_to ? "Past" : "Active"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function QrTab({ qrCode }) {
  return (
    <div className={styles.panel}>
      <h2>
        Counter QR code (<code>qr_codes</code>)
      </h2>
      {qrCode ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", alignItems: "center" }}>
          <div
            style={{
              padding: "1rem",
              borderRadius: "14px",
              border: "2px dashed var(--brand-teal-tint)",
              background: "#f8fcfc",
            }}
          >
            <QrPreviewIcon size={110} />
          </div>
          <div>
            <p className={styles.sub}>
              Target URL: <strong>{qrCode.target_url}</strong>
            </p>
            <p className={styles.sub}>
              Total scans (<code>scan_count</code>): <strong>{qrCode.scan_count}</strong>
            </p>
            <p className={styles.muted} style={{ marginTop: "0.35rem" }}>
              Generated {qrCode.created_at}. Printable QR image is built from{" "}
              <code>qr_codes.target_url</code>.
            </p>
          </div>
        </div>
      ) : (
        <p className={styles.sub}>No QR code issued yet for this shop.</p>
      )}
    </div>
  );
}

export function TeamTab({ team, formError, savedNote, onAddStaff, onRemoveStaff }) {
  return (
    <>
      <form className={styles.panel} onSubmit={onAddStaff} noValidate>
        <h2>
          Add staff login (<code>users</code>, <code>role = &apos;staff&apos;</code>)
        </h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Because <code>shop_app</code> has no grant on <code>users</code>, the API
          verifies <code>session.role === &apos;owner&apos;</code> and inserts via the server role.
        </p>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Staff mobile number *
            <input name="mobile" type="tel" placeholder="9820123456" />
          </label>
          <label className={styles.field}>
            Temporary password *
            <input name="password" type="password" minLength={8} placeholder="Min 8 characters" />
          </label>
        </div>
        {formError && <p className={styles.error}>{formError}</p>}
        {savedNote && (
          <p style={{ marginTop: "0.6rem", color: "var(--success)", fontWeight: 700, fontSize: "0.85rem" }}>
            {savedNote}
          </p>
        )}
        <div className={styles.btnRow}>
          <button type="submit" className={styles.primaryBtn}>
            Add staff account
          </button>
        </div>
      </form>

      <div className={styles.panel}>
        <h2>Shop logins (private — never shown publicly)</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Mobile (login)</th>
                <th>Role</th>
                <th>Shop ID</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {team.map((member) => (
                <tr key={member.id}>
                  <td><strong>{member.mobile}</strong></td>
                  <td>
                    <span className={member.role === "owner" ? styles.badgeTeal : styles.badgeGreen}>
                      {member.role}
                    </span>
                  </td>
                  <td>{member.shop_id}</td>
                  <td>
                    {member.role === "staff" ? (
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => onRemoveStaff(member.id)}
                      >
                        Remove access
                      </button>
                    ) : (
                      <span className={styles.muted}>Primary owner</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function ProfileTab({ shop, isOwner, formError, savedNote, onSaveContact }) {
  return (
    <>
      <form className={styles.panel} onSubmit={onSaveContact} noValidate>
        <h2>Shop contact ({isOwner ? "editable by owner" : "read-only for staff"})</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          <code>GRANT UPDATE (phone, email, opening_hours) ON shops TO shop_app</code>
        </p>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Public phone *
            <input name="phone" defaultValue={shop.phone} disabled={!isOwner} readOnly={!isOwner} />
          </label>
          <label className={styles.field}>
            Email
            <input name="email" type="email" defaultValue={shop.email ?? ""} disabled={!isOwner} readOnly={!isOwner} />
          </label>
          <label className={styles.field}>
            Opening hours
            <input name="opening_hours" defaultValue={shop.opening_hours ?? ""} disabled={!isOwner} readOnly={!isOwner} />
          </label>
        </div>
        {formError && <p className={styles.error}>{formError}</p>}
        {savedNote && (
          <p style={{ marginTop: "0.6rem", color: "var(--success)", fontWeight: 700, fontSize: "0.85rem" }}>
            {savedNote}
          </p>
        )}
        {isOwner && (
          <div className={styles.btnRow}>
            <button type="submit" className={styles.primaryBtn}>
              Save contact details
            </button>
          </div>
        )}
      </form>

      <div className={styles.panel}>
        <h2>Verified shop identity (read-only)</h2>
        <p className={styles.sub} style={{ marginBottom: "1rem" }}>
          Contact platform admin to change your subdomain, type, name, licence holder, address, pincode, GSTIN, or status.
        </p>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            Subdomain
            <input value={shop.subdomain} disabled readOnly />
          </label>
          <label className={styles.field}>
            Pharmacy type
            <input value={getShopTypeLabel(shop.type)} disabled readOnly />
          </label>
          <label className={styles.field}>
            Status
            <input value={shop.status} disabled readOnly />
          </label>
          <label className={styles.field}>
            Shop name
            <input value={shop.name} disabled readOnly />
          </label>
          <label className={styles.field}>
            Licence holder
            <input value={shop.licence_holder} disabled readOnly />
          </label>
          <label className={styles.field}>
            GSTIN
            <input value={shop.gstin ?? "Not registered"} disabled readOnly />
          </label>
          <label className={`${styles.field} ${styles.wide}`}>
            Address
            <input value={`${shop.address}, ${shop.district} — ${shop.pincode}`} disabled readOnly />
          </label>
        </div>
      </div>
    </>
  );
}
