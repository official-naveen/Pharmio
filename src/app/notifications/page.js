// Notifications route surfacing schema-driven alerts
import NotificationsClient from "./NotificationsClient";
import styles from "../dashboard/workspace.module.css";

export const metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <main className={styles.page}>
      <NotificationsClient />
    </main>
  );
}
