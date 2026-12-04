import React from 'react';
import cn from 'classnames';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { getTimingGroups } from '~/logic/HTTPArchive/timings';
import { formatDuration } from '~/logic/HTTPArchive/summary';
import styles from './views.scss';

interface IComponentProps {
  item: IRequest;
}

const getFallback = (item: IRequest): string => {
  if (item.isWebSocket) {
    return 'A WebSocket frame has no timing phases.';
  }

  if (item.isPending) {
    return 'In flight.';
  }

  if (item.isServerSide) {
    return `Measured on the server: ${formatDuration(item.time)}, no network phases.`;
  }

  if (item.isIntercepted) {
    return `Answered locally by a rule after ${formatDuration(item.time)}.`;
  }

  return `${formatDuration(item.time)} - this call reported no phase breakdown.`;
};

/**
 * The waterfall tooltip's phases, laid flat: one segmented bar and a legend.
 * Nested phases (SSL) are skipped for the same reason the bar skips them - they
 * sit inside Initial connection rather than after it.
 */
const TimingRibbon = ({ item }: IComponentProps) => {
  const { groups, total } = getTimingGroups(item.timings);
  const phases = groups.flatMap((group) => group.phases).filter((phase) => !phase.isNested && phase.duration > 0);

  if (!phases.length || total <= 0) {
    return <p className={styles.ribbonFallback}>{getFallback(item)}</p>;
  }

  return (
    <div className={styles.ribbon}>
      <div className={styles.ribbonBar} role="img" aria-label={`Timing breakdown, ${formatDuration(total)}`}>
        {phases.map((phase) => (
          <span
            key={phase.label}
            className={cn(styles.ribbonSegment, styles[phase.tone])}
            style={{ flexGrow: phase.duration }}
            title={`${phase.label}: ${formatDuration(phase.duration)}`}
          />
        ))}
      </div>
      <div className={styles.ribbonLegend}>
        {phases.map((phase) => (
          <span key={phase.label} className={styles.ribbonLegendItem}>
            <span className={cn(styles.ribbonSwatch, styles[phase.tone])} />
            {phase.label}
            <span className={styles.ribbonValue}>{formatDuration(phase.duration)}</span>
          </span>
        ))}
        <span className={styles.ribbonTotal}>{formatDuration(total)}</span>
      </div>
    </div>
  );
};

export default TimingRibbon;
