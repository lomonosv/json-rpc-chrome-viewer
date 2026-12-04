import Icon, { type IconName } from '~/components/ui/Icon';
import SectionHeading from '~/components/ui/SectionHeading';
import styles from './features.module.css';

interface IFeature {
  icon: IconName;
  title: string;
  text: string;
}

// One sentence each: the live panel above already shows what these look like.
const features: IFeature[] = [
  {
    icon: 'layers',
    title: 'Calls by method',
    text:
      'Zero config for any JSON-RPC 2.0 API. Batches split into one row per call, each paired with its ' +
      'response by id.'
  },
  {
    icon: 'socket',
    title: 'HTTP and WebSocket',
    text: 'JSON-RPC over WebSocket lands in the same list, SockJS included, with direction marked.'
  },
  {
    icon: 'timer',
    title: 'Timing waterfall',
    text: 'Queueing, DNS, connect, wait and download per call, like the Network panel.'
  },
  {
    icon: 'search',
    title: 'Search inside JSON',
    text: 'Filter by method, params, results or error codes; matches highlight in the panes.'
  },
  {
    icon: 'mask',
    title: 'Mock JSON-RPC responses',
    text: 'Answer a method from a local rule — result or error, status, delay. Only while DevTools is open.'
  },
  {
    icon: 'server',
    title: 'Server-side calls',
    text: 'See the calls your SSR or BFF made while rendering the page, grouped above the page’s own.'
  }
];

export default function Features() {
  return (
    <section id="features" className="section" aria-labelledby="features-title">
      <div className="container">
        <SectionHeading
          id="features-title"
          eyebrow="Features"
          title="What it does"
          lead="The Network panel, read by JSON-RPC method instead of by URL — plus mocks and server-side calls."
        />
        <ul className={styles.grid}>
          {features.map((feature) => (
            <li key={feature.title} className={styles.item}>
              <span className={styles.icon} aria-hidden="true">
                <Icon name={feature.icon} size={18} />
              </span>
              <div>
                <h3 className={styles.title}>{feature.title}</h3>
                <p className={styles.text}>{feature.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
