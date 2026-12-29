// Shop owner/staff dashboard route
import DashboardClient from "./DashboardClient";
import styles from "./workspace.module.css";

export const metadata = { title: "Shop dashboard" };

export default function DashboardPage() {
  return (
    <main className={styles.page}>
      <DashboardClient />
    </main>
  );
}
