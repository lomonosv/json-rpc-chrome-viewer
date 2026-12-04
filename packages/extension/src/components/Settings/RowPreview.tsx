import React from 'react';
import cn from 'classnames';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import useVisibleColumns from '~/components/RequestList/useVisibleColumns';
import { SortField } from '~/logic/HTTPArchive/SortField';
import styles from './rowPreview.scss';

const cells: Partial<Record<SortField, React.ReactNode>> = {
  [SortField.Waterfall]: <span className={styles.bar} />,
  [SortField.Status]: <span className={styles.status}>200</span>,
  [SortField.Size]: '1.2 kB',
  [SortField.Time]: '212'
};

/**
 * Two sample table rows drawn from the live settings, so a toggle shows its
 * effect before you close the page. Columns come from useVisibleColumns, the
 * same hook the real list uses, so order and the narrow-panel rule match.
 */
const RowPreview = () => {
  const { compactRows, showRequestUrl, showCorsBadge, showWebsocketBadge } = useSettingsContext();
  const columns = useVisibleColumns();
  const showUrl = showRequestUrl && !compactRows;

  const renderRow = (method: string, url: string, badge: 'cors' | 'ws') => (
    <div className={cn(styles.row, { [styles.isCompact]: compactRows })}>
      <div className={styles.method}>
        <span className={styles.methodName}>{method}</span>
        {showUrl && (
          <span className={styles.url}>
            {badge === 'cors' && showCorsBadge && <span className={styles.badge}>CORS</span>}
            {badge === 'ws' && showWebsocketBadge && <span className={cn(styles.badge, styles.ws)}>WS ↑</span>}
            {url}
          </span>
        )}
      </div>
      {columns.map((field) => (
        <span key={field} className={cn(styles.cell, { [styles.isWaterfall]: field === SortField.Waterfall })}>
          {badge === 'ws' && field !== SortField.Waterfall ? '' : cells[field]}
        </span>
      ))}
    </div>
  );

  return (
    <div className={styles.preview} aria-label="Preview of a request row" role="img">
      {renderRow('getProfile', 'https://api.example.com/rpc', 'cors')}
      {renderRow('eth_subscribe', 'wss://stream.example.com', 'ws')}
    </div>
  );
};

export default RowPreview;
