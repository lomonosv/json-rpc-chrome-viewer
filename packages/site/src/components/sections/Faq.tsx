import SectionHeading from '~/components/ui/SectionHeading';
import { faq } from '~/lib/faq';
import styles from './faq.module.css';

// Collapsed answers keep the page compact; they are in the HTML either way.
export default function Faq() {
  return (
    <section id="faq" className="section" aria-labelledby="faq-title">
      <div className="container">
        <SectionHeading id="faq-title" eyebrow="FAQ" title="Questions" />
        <div className={styles.list}>
          {faq.map((item) => (
            <details key={item.question} className={styles.item}>
              <summary className={styles.question}>{item.question}</summary>
              <p className={styles.answer}>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
