import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import cn from 'classnames';
import { Resizable } from 're-resizable';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { defaultTimelineLabelWidth, useCacheContext } from '~/logic/CacheContext/CacheContext';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { getRequestLabel } from '~/logic/HTTPArchive/filters';
import { formatDuration, getCallFailure, isHttpFailureCode } from '~/logic/HTTPArchive/summary';
import ListSummary from '~/components/RequestList/ListSummary';
import { getRequestEnd } from '~/components/RequestList/timeline';
import RequestDetail from '~/components/RequestDetail';
import useListClock from '../shared/useListClock';
import { getCallTone } from '../shared/callTone';
import { CallBadges, StatusPill } from '../shared/CallBadges';
import CallActions from '../shared/CallActions';
import TimingRibbon from '../shared/TimingRibbon';
import GroupHeading from '../shared/GroupHeading';
import { ILane, getSections, getTicks } from './lanes';
import styles from './timeline.scss';

const densityBuckets = 64;
const minBrushFraction = 0.004;
const minLanesHeight = 120;
const minLabelWidth = 120;
const maxLabelWidth = 640;
const labelKeyStep = 16;
// Room one tick label needs, "1000 ms" included, plus a gap.
const tickLabelWidth = 64;

// Half the panel at most, as the CSS min() caps it, so the stored width never
// runs ahead of what is drawn and a later drag has no dead zone.
const clampLabelWidth = (width: number, containerWidth: number) =>
  Math.round(Math.min(Math.max(width, minLabelWidth), maxLabelWidth, Math.max(containerWidth / 2, minLabelWidth)));

interface IRange {
  from: number;
  to: number;
}

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

const TimelineView = () => {
  const overviewRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const [rulerWidth, setRulerWidth] = useState<number>(0);
  const lanesRef = useRef<Resizable>(null);
  const { requests, rows, selected, setSelected } = useRequestContext();
  const { stackedListHeight, updateStackedListHeight, timelineLabelWidth, updateTimelineLabelWidth } =
    useCacheContext();
  // The live width while dragging; storage is written once, on drop.
  const [draftLabelWidth, setDraftLabelWidth] = useState<number>(null);
  const labelDragRef = useRef<{ x: number; width: number }>(null);
  const labelWidth = draftLabelWidth ?? timelineLabelWidth;
  const { now, timeline } = useListClock(requests);
  // Stored as fractions of the session, so a zoom survives new traffic.
  const [range, setRange] = useState<IRange>(null);
  const [draft, setDraft] = useState<IRange>(null);
  const dragStartRef = useRef<number>(null);
  const sections = useMemo(() => getSections(rows), [rows]);
  const visible = draft ?? range ?? { from: 0, to: 1 };
  const viewFrom = timeline.start + visible.from * timeline.span;
  const viewTo = timeline.start + visible.to * timeline.span;
  const viewSpan = Math.max(viewTo - viewFrom, 1);
  const toPercent = (time: number) => ((time - viewFrom) / viewSpan) * 100;
  const maxTicks = rulerWidth ? Math.max(2, Math.floor(rulerWidth / tickLabelWidth)) : 8;
  const ticks = useMemo(
    () => getTicks(viewFrom, viewTo, timeline.start, maxTicks),
    [viewFrom, viewTo, timeline.start, maxTicks]
  );

  useLayoutEffect(() => {
    const ruler = rulerRef.current;

    if (!ruler || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(() => setRulerWidth(ruler.clientWidth));

    observer.observe(ruler);
    setRulerWidth(ruler.clientWidth);

    return () => observer.disconnect();
  }, []);

  const density = useMemo(() => {
    const buckets = Array.from({ length: densityBuckets }, () => ({ count: 0, hasError: false }));

    requests.forEach((request) => {
      const index = Math.min(
        densityBuckets - 1,
        Math.floor(((request.startTime - timeline.start) / timeline.span) * densityBuckets)
      );
      buckets[index].count += 1;
      buckets[index].hasError = buckets[index].hasError || !!getCallFailure(request);
    });

    const max = Math.max(1, ...buckets.map((bucket) => bucket.count));

    return buckets.map((bucket) => ({ ...bucket, height: (bucket.count / max) * 100 }));
  }, [requests, timeline]);

  const getFraction = (clientX: number) => {
    const rect = overviewRef.current.getBoundingClientRect();

    return clamp((clientX - rect.left) / rect.width);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = getFraction(e.clientX);
    setDraft(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current === null) return;

    const at = getFraction(e.clientX);

    setDraft({ from: Math.min(at, dragStartRef.current), to: Math.max(at, dragStartRef.current) });
  };

  const handlePointerUp = () => {
    if (dragStartRef.current === null) return;

    dragStartRef.current = null;
    // A click rather than a drag zooms back out.
    setRange(draft && draft.to - draft.from > minBrushFraction ? draft : null);
    setDraft(null);
  };

  const handleOverviewKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' || e.key === '0') {
      e.stopPropagation();
      setRange(null);
    }
  };

  const handleLabelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Start from what is drawn, which the CSS may have capped below the stored width.
    labelDragRef.current = { x: e.clientX, width: Math.min(labelWidth, rootRef.current.clientWidth / 2) };
  };

  const handleLabelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!labelDragRef.current) return;

    setDraftLabelWidth(
      clampLabelWidth(labelDragRef.current.width + e.clientX - labelDragRef.current.x, rootRef.current.clientWidth)
    );
  };

  const handleLabelPointerUp = () => {
    if (!labelDragRef.current) return;

    labelDragRef.current = null;

    if (draftLabelWidth !== null) {
      updateTimelineLabelWidth(draftLabelWidth);
      setDraftLabelWidth(null);
    }
  };

  const handleLabelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -labelKeyStep, ArrowRight: labelKeyStep }[e.key];

    if (!step) return;

    e.preventDefault();
    e.stopPropagation();
    updateTimelineLabelWidth(clampLabelWidth(labelWidth + step, rootRef.current.clientWidth));
  };

  const zoomToCall = (call: IRequest) => {
    const end = getRequestEnd(call, now);
    const pad = Math.max((end - call.startTime) * 0.6, timeline.span * 0.02);

    setRange({
      from: clamp((call.startTime - pad - timeline.start) / timeline.span),
      to: clamp((end + pad - timeline.start) / timeline.span)
    });
  };

  const renderMark = (call: IRequest) => {
    const end = getRequestEnd(call, now);

    if (end < viewFrom || call.startTime > viewTo) {
      return null;
    }

    const isSelected = selected?.uuid === call.uuid;
    const label = `${getRequestLabel(call)}, ${call.isWebSocket ? 'frame' : formatDuration(end - call.startTime)}`;

    if (call.isWebSocket) {
      return (
        <button
          key={call.uuid}
          type="button"
          aria-label={label}
          title={label}
          className={cn(styles.tick, styles[getCallTone(call)], { [styles.isSelected]: isSelected })}
          style={{ left: `${toPercent(call.startTime)}%` }}
          onClick={() => setSelected(call)}
        />
      );
    }

    const left = Math.max(toPercent(call.startTime), 0);
    const right = Math.min(toPercent(end), 100);

    return (
      <button
        key={call.uuid}
        type="button"
        aria-label={label}
        title={label}
        className={cn(styles.bar, styles[getCallTone(call)], {
          [styles.isSelected]: isSelected,
          [styles.isPending]: call.isPending
        })}
        style={{ left: `${left}%`, width: `max(${Math.max(right - left, 0)}%, 4px)` }}
        onClick={() => setSelected(call)}
        onDoubleClick={() => zoomToCall(call)}
      />
    );
  };

  const renderLane = (lane: ILane) => {
    const hasSelected = lane.calls.some((call) => call.uuid === selected?.uuid);
    const timed = lane.calls.filter((call) => !call.isWebSocket && !call.isPending);
    const average = timed.length ? timed.reduce((sum, call) => sum + call.time, 0) / timed.length : 0;
    const hasError = lane.calls.some((call) => !!getCallFailure(call));

    return (
      <div key={lane.key} className={cn(styles.lane, { [styles.isActive]: hasSelected })}>
        <button
          type="button"
          className={cn(styles.laneLabel, { [styles.hasError]: hasError })}
          onClick={() => setSelected(lane.calls[lane.calls.length - 1])}
          title={`${lane.label} - select the latest call`}
        >
          <span className={styles.laneMethod}>{lane.label}</span>
          <span className={styles.laneMeta}>
            {lane.calls.length > 1 ? `×${lane.calls.length}` : ''}
            {average ? ` ${formatDuration(average)}` : ''}
          </span>
        </button>
        <div className={styles.track}>
          {ticks.map((tick) => (
            <span key={tick.at} className={styles.gridLine} style={{ left: `${toPercent(tick.at)}%` }} />
          ))}
          {lane.calls.map(renderMark)}
        </div>
      </div>
    );
  };

  const brush = draft ?? range;
  const selectedFailure = selected ? getCallFailure(selected) : null;
  const lanes = (
    <div className={styles.lanes}>
      {sections.map((section) =>
        section.kind === 'group' ? (
          <React.Fragment key={section.group.id}>
            <div className={styles.sectionHeading}>
              <GroupHeading group={section.group} className={styles.groupHeading} />
            </div>
            {section.group.isExpanded && section.lanes.map(renderLane)}
          </React.Fragment>
        ) : (
          <React.Fragment key={section.key}>
            <div className={styles.sectionTitle}>{section.label}</div>
            {section.lanes.map(renderLane)}
          </React.Fragment>
        )
      )}
    </div>
  );

  return (
    <div ref={rootRef} className={styles.timeline} style={{ '--lane-label': `${labelWidth}px` } as React.CSSProperties}>
      <div
        className={cn(styles.labelResizer, { [styles.isDragging]: draftLabelWidth !== null })}
        role="separator"
        aria-orientation="vertical"
        aria-label="Method column width"
        aria-valuenow={labelWidth}
        aria-valuemin={minLabelWidth}
        aria-valuemax={maxLabelWidth}
        tabIndex={0}
        title="Drag to resize the method column · double-click to reset"
        onPointerDown={handleLabelPointerDown}
        onPointerMove={handleLabelPointerMove}
        onPointerUp={handleLabelPointerUp}
        onPointerCancel={handleLabelPointerUp}
        onDoubleClick={() => updateTimelineLabelWidth(defaultTimelineLabelWidth)}
        onKeyDown={handleLabelKeyDown}
      />
      <div className={styles.overviewRow}>
        <div className={styles.overviewLabel}>
          <span className={styles.caption}>Overview</span>
          <span className={styles.rangeText}>
            {formatDuration(viewFrom - timeline.start)} – {formatDuration(viewTo - timeline.start)}
          </span>
          {range && (
            <button type="button" className={styles.reset} onClick={() => setRange(null)}>
              Show all
            </button>
          )}
        </div>
        <div
          ref={overviewRef}
          className={styles.overview}
          role="slider"
          tabIndex={0}
          aria-label="Drag to zoom into a time range; Escape shows all"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(visible.from * 100)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={handleOverviewKeyDown}
        >
          <div className={styles.density} aria-hidden="true">
            {density.map((bucket, index) => (
              <span
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                className={cn(styles.densityBar, { [styles.hasError]: bucket.hasError })}
                style={{ height: `${bucket.count ? Math.max(bucket.height, 8) : 0}%` }}
              />
            ))}
          </div>
          {brush && (
            <span
              className={styles.brush}
              style={{ left: `${brush.from * 100}%`, width: `${(brush.to - brush.from) * 100}%` }}
            />
          )}
          {!brush && <span className={styles.overviewHint}>Drag to zoom</span>}
        </div>
      </div>
      <div className={styles.rulerRow} aria-hidden="true">
        <span className={styles.rulerSpacer} />
        <div ref={rulerRef} className={styles.ruler}>
          {ticks.map((tick) => (
            <span key={tick.at} className={styles.rulerTick} style={{ left: `${toPercent(tick.at)}%` }}>
              {tick.label}
            </span>
          ))}
        </div>
      </div>
      {!selected && <div className={styles.lanesScroll}>{lanes}</div>}
      {selected && (
        <>
          <Resizable
            ref={lanesRef}
            className={styles.lanesResizable}
            enable={{
              top: false,
              right: false,
              bottom: true,
              left: false,
              topRight: false,
              bottomRight: false,
              bottomLeft: false,
              topLeft: false
            }}
            minHeight={minLanesHeight}
            maxHeight="80%"
            defaultSize={{ width: '100%', height: stackedListHeight }}
            onResizeStop={() => updateStackedListHeight(lanesRef.current.size.height)}
            handleClasses={{ bottom: styles.lanesHandle }}
          >
            {/* Scrolls inside, so the resize handle stays pinned to the edge. */}
            <div className={styles.lanesInner}>{lanes}</div>
          </Resizable>
          <div className={styles.selection}>
            <div className={styles.selectionHeader}>
              <CallBadges item={selected} />
              <span className={styles.selectionMethod} data-method-label>
                {getRequestLabel(selected)}
              </span>
              <StatusPill item={selected} />
              {selectedFailure && (
                <span className={styles.selectionFailure}>
                  {[isHttpFailureCode(selectedFailure.code) ? '' : selectedFailure.code, selectedFailure.message]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              )}
              <span className={styles.selectionActions}>
                <CallActions item={selected} />
              </span>
              <span className={styles.selectionTiming}>
                <TimingRibbon item={selected} />
              </span>
            </div>
            <RequestDetail />
          </div>
        </>
      )}
      <ListSummary requests={requests} timelineSpan={requests.length ? timeline.span : 0} />
    </div>
  );
};

export default TimelineView;
