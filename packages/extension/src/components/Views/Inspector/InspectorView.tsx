import React, { useEffect, useRef } from 'react';
import cn from 'classnames';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { getRequestLabel } from '~/logic/HTTPArchive/filters';
import { formatDuration, formatSize, getCallFailure, isHttpFailureCode } from '~/logic/HTTPArchive/summary';
import useSearchHighlight, { HighlightName } from '~/logic/common/useSearchHighlight';
import useNamespaceHighlight from '~/components/RequestList/useNamespaceHighlight';
import ListSummary from '~/components/RequestList/ListSummary';
import { ITimeline, getRequestEnd } from '~/components/RequestList/timeline';
import useListClock from '../shared/useListClock';
import useAutoScroll from '../shared/useAutoScroll';
import { getHost } from '../shared/callText';
import { getCallTone } from '../shared/callTone';
import { CallBadges, StatusPill } from '../shared/CallBadges';
import CallActions from '../shared/CallActions';
import TimingRibbon from '../shared/TimingRibbon';
import InlineDetail from '../shared/InlineDetail';
import GroupHeading from '../shared/GroupHeading';
import styles from './inspector.scss';

interface IRowProps {
  item: IRequest;
  timeline: ITimeline;
  now: number;
}

const getBarStyle = (item: IRequest, timeline: ITimeline, now: number): React.CSSProperties => {
  const left = ((item.startTime - timeline.start) / timeline.span) * 100;
  const width = ((getRequestEnd(item, now) - item.startTime) / timeline.span) * 100;

  return { left: `${Math.max(left, 0)}%`, width: `max(${Math.max(width, 0)}%, 3px)` };
};

const getDuration = (item: IRequest): string => {
  if (item.isWebSocket) return '';
  if (item.isPending) return '…';

  return formatDuration(item.time);
};

const InspectorRow = ({ item, timeline, now }: IRowProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const { selected, setSelected, clearSelection } = useRequestContext();
  const isSelected = selected?.uuid === item.uuid;
  const tone = getCallTone(item);
  const error = getCallFailure(item);

  useEffect(() => {
    if (isSelected) {
      ref.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isSelected]);

  if (!isSelected) {
    return (
      <div ref={ref} className={styles.rowWrapper}>
        <button
          type="button"
          className={cn(styles.row, styles[tone], { [styles.isServer]: item.isServerSide })}
          onClick={() => setSelected(item)}
        >
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.methodCell}>
            <CallBadges item={item} />
            <span className={styles.method} data-method-label>
              {getRequestLabel(item)}
            </span>
            {error && (
              <span className={styles.errorText}>
                {error.code && <span className={styles.errorCode}>{error.code}</span>}
                {error.message}
              </span>
            )}
          </span>
          <span className={styles.host}>{getHost(item.request.url)}</span>
          <span className={styles.mini} aria-hidden="true">
            <span className={styles.miniBar} style={getBarStyle(item, timeline, now)} />
          </span>
          <span className={styles.num}>{getDuration(item)}</span>
          <span className={styles.num}>
            {item.isWebSocket || item.isPending ? '' : formatSize(item.response.content.size)}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div ref={ref} className={cn(styles.card, styles[tone])}>
      <div className={styles.cardHeader} onClick={clearSelection}>
        <span className={styles.dot} aria-hidden="true" />
        <CallBadges item={item} />
        <span className={styles.cardMethod} data-method-label>
          {getRequestLabel(item)}
        </span>
        <StatusPill item={item} />
        {error && (
          <span className={styles.errorText}>
            {error.code && !isHttpFailureCode(error.code) && <span className={styles.errorCode}>{error.code}</span>}
            {error.message}
          </span>
        )}
        <span className={styles.cardUrl} title={item.request.url}>
          {item.request.url}
        </span>
        <CallActions item={item} />
        <button
          type="button"
          className={styles.collapse}
          title="Collapse (Esc)"
          aria-label="Collapse"
          onClick={(e) => {
            e.stopPropagation();
            clearSelection();
          }}
        />
      </div>
      <div className={styles.cardTiming}>
        <TimingRibbon item={item} />
      </div>
      <InlineDetail />
    </div>
  );
};

const InspectorView = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { requests, rows, filter } = useRequestContext();
  const { caseSensitiveSearch } = useSettingsContext();
  const { now, timeline } = useListClock(requests);

  useSearchHighlight(scrollRef, HighlightName.List, filter, caseSensitiveSearch, `.${styles.columns}`);
  useNamespaceHighlight(scrollRef);
  useAutoScroll(scrollRef);

  return (
    <div className={styles.inspector}>
      <div ref={scrollRef} className={styles.scroll}>
        <div className={styles.columns} aria-hidden="true">
          <span />
          <span>Method</span>
          <span>Host</span>
          <span>Timeline</span>
          <span className={styles.alignEnd}>Time</span>
          <span className={styles.alignEnd}>Size</span>
        </div>
        <div className={styles.list}>
          {rows.map((row) =>
            row.kind === 'group' ? (
              <GroupHeading key={row.group.id} group={row.group} className={styles.group} />
            ) : (
              <InspectorRow key={row.request.uuid} item={row.request} timeline={timeline} now={now} />
            )
          )}
        </div>
      </div>
      <ListSummary requests={requests} timelineSpan={requests.length ? timeline.span : 0} />
    </div>
  );
};

export default InspectorView;
