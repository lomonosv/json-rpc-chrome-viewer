import React, { useMemo } from 'react';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { PanelEvent, commandShortcut, emitPanelEvent } from '~/logic/common/panelEvents';
import { formatDuration, formatSize, getListSummary } from '~/logic/HTTPArchive/summary';
import styles from './requestList.scss';

interface IComponentProps {
  requests: IRequest[];
  timelineSpan: number;
}

const ListSummary = ({ requests, timelineSpan }: IComponentProps) => {
  const { count, errors, slow, size } = useMemo(() => getListSummary(requests), [requests]);
  const { hiddenCounts } = useRequestContext();
  const { setIncludeJsonRpcLogs, setIncludeWebsocketLogs, setIncludeServerLogs } = useSettingsContext();
  // The include toggles left the toolbar; this is where a hidden kind of call
  // still announces itself, one click from showing again.
  const hidden = [
    { count: hiddenCounts.http, label: 'HTTP', show: () => setIncludeJsonRpcLogs(true) },
    { count: hiddenCounts.websocket, label: 'WebSocket', show: () => setIncludeWebsocketLogs(true) },
    { count: hiddenCounts.server, label: 'server', show: () => setIncludeServerLogs(true) }
  ].filter((item) => item.count > 0);

  return (
    <div className={styles.listSummary}>
      <span>
        {count} {count === 1 ? 'request' : 'requests'}
      </span>
      {!!errors && (
        <span className={styles.summaryErrors}>
          {errors} {errors === 1 ? 'error' : 'errors'}
        </span>
      )}
      {!!slow && (
        <span className={styles.summarySlow} title="Calls that took 1 s or longer">
          {slow} slow
        </span>
      )}
      <span title="Response bodies, as reported by the network">{formatSize(size)}</span>
      {count > 1 && (
        <span className={styles.summarySpan} title="From the first request's start to the last one's end">
          {formatDuration(timelineSpan)}
        </span>
      )}
      <div className={styles.summaryAside}>
        {hidden.map((item) => (
          <button
            key={item.label}
            type="button"
            className={styles.summaryHidden}
            title={`Show ${item.label} calls (Settings → Capture)`}
            onClick={item.show}
          >
            {item.count} {item.label} hidden
          </button>
        ))}
        <button
          type="button"
          className={styles.summaryShortcut}
          title="Command palette"
          onClick={() => emitPanelEvent(PanelEvent.OpenCommandPalette)}
        >
          <kbd>{commandShortcut}</kbd>
          Commands
        </button>
      </div>
    </div>
  );
};

export default ListSummary;
