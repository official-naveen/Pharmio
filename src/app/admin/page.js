// Platform admin console route
import AdminClient from "./AdminClient";
import styles from "../dashboard/workspace.module.css";

export const metadata = { title: "Admin console" };

export default function AdminPage() {
  return (
    <main className={styles.page}>
      <AdminClient />
    </main>
  );
}
