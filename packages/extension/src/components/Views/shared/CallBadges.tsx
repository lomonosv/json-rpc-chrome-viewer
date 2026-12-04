import React from 'react';
import cn from 'classnames';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { getStatusTone } from '~/logic/HTTPArchive/summary';
import styles from './views.scss';

interface IComponentProps {
  item: IRequest;
}

// The same meanings as the table's badges: blue server, amber mock, green
// websocket (with its direction).
export const CallBadges = ({ item }: IComponentProps) => (
  <>
    {item.isServerSide && (
      <span className={cn(styles.badge, styles.isServer)} title="Called by the server while answering a request">
        SERVER
      </span>
    )}
    {item.isIntercepted && (
      <span className={cn(styles.badge, styles.isMock)} title="Answered by an interceptor rule">
        MOCK
      </span>
    )}
    {item.isWebSocket && (
      <span className={cn(styles.badge, styles.isWebsocket)}>
        WS {item.websocketMessageType === 'income' ? '↓' : '↑'}
      </span>
    )}
  </>
);

export const StatusPill = ({ item }: IComponentProps) => {
  if (item.isWebSocket) {
    return null;
  }

  if (item.isPending) {
    return <span className={cn(styles.statusPill, styles.isPending)}>Pending</span>;
  }

  const status = Math.ceil(item.response.status);

  return <span className={cn(styles.statusPill, styles[getStatusTone(status)])}>{status}</span>;
};
