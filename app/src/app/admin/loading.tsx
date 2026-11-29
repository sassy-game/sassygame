import styles from "@/components/admin/admin.module.css";

// While the next admin page is on its way: its outline in place at once (shown only if it takes a moment), so a click
// always answers. The sidebar, the top bar and the save status stay as they are.

export default function AdminLoading() {
  return (
    <div className={styles.loading} role="status" aria-label="Laadin…">
      <div className={styles.skelHead}>
        <span className={styles.skel} />
        <span className={styles.skel} />
      </div>
      <div className={styles.skelList}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <span className={styles.skel} />
            <span className={styles.skel} />
            <span className={styles.skel} />
          </div>
        ))}
      </div>
    </div>
  );
}
