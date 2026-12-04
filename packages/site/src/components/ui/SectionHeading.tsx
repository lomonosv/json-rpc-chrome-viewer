import styles from './sectionHeading.module.css';

interface ISectionHeadingProps {
  id: string;
  eyebrow: string;
  title: string;
  lead?: string;
}

// One heading pattern for every section: a small mono label, the <h2>, and an
// optional one-line lead. The <h2> carries the id that the section's
// aria-labelledby points at.
export default function SectionHeading({ id, eyebrow, title, lead }: ISectionHeadingProps) {
  return (
    <header className={styles.heading}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      {lead && <p className={styles.lead}>{lead}</p>}
    </header>
  );
}
