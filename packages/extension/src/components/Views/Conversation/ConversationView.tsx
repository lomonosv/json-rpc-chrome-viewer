import React, { useEffect, useMemo, useRef } from 'react';
import cn from 'classnames';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { getRequestLabel } from '~/logic/HTTPArchive/filters';
import { Slowness, formatDuration, getSlowness, isHttpFailureCode } from '~/logic/HTTPArchive/summary';
import useSearchHighlight, { HighlightName } from '~/logic/common/useSearchHighlight';
import useNamespaceHighlight from '~/components/RequestList/useNamespaceHighlight';
import ListSummary from '~/components/RequestList/ListSummary';
import useListClock from '../shared/useListClock';
import useAutoScroll from '../shared/useAutoScroll';
import { ReplyKind, formatOffset, getHost, getParamsPreview, getReply } from '../shared/callText';
import { CallBadges, StatusPill } from '../shared/CallBadges';
import CallActions from '../shared/CallActions';
import TimingRibbon from '../shared/TimingRibbon';
import InlineDetail from '../shared/InlineDetail';
import GroupHeading from '../shared/GroupHeading';
import styles from './conversation.scss';

interface ITurnProps {
  item: IRequest;
  offset: number;
  slowest: number;
  now: number;
}

const replyLabels: Record<ReplyKind, string> = {
  [ReplyKind.Result]: 'result',
  [ReplyKind.Error]: 'error',
  [ReplyKind.Pending]: 'pending',
  [ReplyKind.None]: 'no body'
};

const Turn = ({ item, offset, slowest, now }: ITurnProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const { selected, setSelected, clearSelection } = useRequestContext();
  const isSelected = selected?.uuid === item.uuid;
  const reply = getReply(item);
  const isOutgoingFrame = item.isWebSocket && item.websocketMessageType !== 'income';
  const isIncomingFrame = item.isWebSocket && item.websocketMessageType === 'income';
  // An incoming frame with a method is the server talking first: a push.
  const isPush = isIncomingFrame && !!item.websocketJSON?.method;
  const duration = item.isPending ? Math.max(now - item.startTime, 0) : item.time;
  const slowness = getSlowness(item);
  const toggle = () => (isSelected ? clearSelection() : setSelected(item));

  useEffect(() => {
    if (isSelected) {
      ref.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isSelected]);

  const renderRequest = () => (
    <button
      type="button"
      className={cn(styles.request, { [styles.isOpen]: isSelected })}
      aria-expanded={isSelected}
      onClick={toggle}
    >
      <span className={styles.bubbleHead}>
        <CallBadges item={item} />
        <span className={styles.method} data-method-label>
          {getRequestLabel(item)}
        </span>
        <span className={styles.host}>{getHost(item.request.url)}</span>
      </span>
      <span className={styles.preview}>{getParamsPreview(item) || 'no params'}</span>
    </button>
  );

  const renderReply = () => {
    const isClickable = isIncomingFrame;
    const Tag = isClickable ? 'button' : 'div';

    return (
      <Tag
        {...(isClickable ? { type: 'button' as const, onClick: toggle, 'aria-expanded': isSelected } : {})}
        className={cn(styles.reply, {
          [styles.isError]: reply.kind === ReplyKind.Error,
          [styles.isPending]: reply.kind === ReplyKind.Pending,
          [styles.isPush]: isPush,
          [styles.isOpen]: isClickable && isSelected
        })}
      >
        <span className={styles.bubbleHead}>
          {isIncomingFrame && <CallBadges item={item} />}
          {isPush && (
            <span className={styles.method} data-method-label>
              {getRequestLabel(item)}
            </span>
          )}
          {!isPush && reply.code && !isHttpFailureCode(reply.code) && (
            <span className={styles.errorCode}>{reply.code}</span>
          )}
          <StatusPill item={item} />
          <span className={styles.replyKind}>{isPush ? 'push' : replyLabels[reply.kind]}</span>
        </span>
        <span className={styles.preview}>{isPush ? getParamsPreview(item) : reply.text}</span>
      </Tag>
    );
  };

  return (
    <div ref={ref} className={styles.turn}>
      <span className={styles.gutter}>{formatOffset(offset)}</span>
      <div className={cn(styles.pair, { [styles.isServer]: item.isServerSide })}>
        {!isIncomingFrame && renderRequest()}
        {!item.isWebSocket && (
          <div
            className={cn(styles.latency, {
              [styles.isSlow]: slowness !== Slowness.Normal,
              [styles.isPending]: item.isPending
            })}
          >
            <span className={styles.track}>
              <span
                className={styles.fill}
                style={{ width: `${Math.max(2, Math.min(100, (duration / slowest) * 100))}%` }}
              />
            </span>
            <span>
              {item.isPending ? 'in flight · ' : ''}
              {formatDuration(duration)}
              {slowness !== Slowness.Normal ? ' · slow' : ''}
            </span>
          </div>
        )}
        {!isOutgoingFrame && renderReply()}
        {isSelected && (
          <div className={styles.expanded}>
            <div className={styles.expandedHeader}>
              <TimingRibbon item={item} />
              <CallActions item={item} />
            </div>
            <InlineDetail className={styles.detail} />
          </div>
        )}
      </div>
    </div>
  );
};

const ConversationView = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { requests, rows, filter } = useRequestContext();
  const { caseSensitiveSearch } = useSettingsContext();
  const { now, timeline } = useListClock(requests);
  // Latency bars share one scale, the slowest finished call in view.
  const slowest = useMemo(
    () => Math.max(1, ...requests.filter((request) => !request.isWebSocket).map((request) => request.time || 0)),
    [requests]
  );

  useSearchHighlight(scrollRef, HighlightName.List, filter, caseSensitiveSearch);
  useNamespaceHighlight(scrollRef);
  useAutoScroll(scrollRef);

  return (
    <div className={styles.conversation}>
      <div ref={scrollRef} className={styles.scroll}>
        <div className={styles.thread}>
          {rows.map((row) =>
            row.kind === 'group' ? (
              <GroupHeading key={row.group.id} group={row.group} className={styles.group} />
            ) : (
              <Turn
                key={row.request.uuid}
                item={row.request}
                offset={row.request.startTime - timeline.start}
                slowest={slowest}
                now={now}
              />
            )
          )}
        </div>
      </div>
      <ListSummary requests={requests} timelineSpan={requests.length ? timeline.span : 0} />
    </div>
  );
};

export default ConversationView;
