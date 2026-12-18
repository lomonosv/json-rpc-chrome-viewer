import React, { useEffect, useRef, useState } from 'react';
import cn from 'classnames';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { useInterceptorContext } from '~/logic/Interceptor/InterceptorContext';
import useEditRequestModal from './EditRequestModal/useEditRequestModal';
import Button from '~/components/common/Button';
import CopyButton from '~/components/common/CopyButton';
import Icon, { IconType } from '~/components/common/Icon';
import Waterfall from './Waterfall';
import { getRequestLabel } from '~/logic/HTTPArchive/filters';
import { SortField } from '~/logic/HTTPArchive/SortField';
import {
  Slowness,
  formatSize,
  getErrorSummary,
  getCallFailure,
  isHttpFailure,
  getSlowness,
  getStatusTone
} from '~/logic/HTTPArchive/summary';
import { ResizableColumn, getColumnWidthStyle } from '../columns';
import useVisibleColumns from '../useVisibleColumns';
import { ITimeline } from '../timeline';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import styles from './request.scss';

const rowStaggerMs = 18;

// The scheme is noise in a list of endpoints; the title keeps the full url.
const getShortUrl = (url: string): string => url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
const maxStaggeredRows = 10;

interface IComponentProps {
  item: IRequest;
  timeline: ITimeline;
  now: number;
  revealIndex?: number;
}

const Request = ({ item, timeline, now, revealIndex }: IComponentProps) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const { selected, setSelected } = useRequestContext();
  const isSelected = item.uuid === selected?.uuid;
  const { showRequestUrl, showCorsBadge } = useSettingsContext();
  const visibleColumns = useVisibleColumns();
  // Resend fires from the inspected page and interceptor rules patch the page's
  // fetch, so neither can act on a call the server made: its url may not even
  // be reachable from the browser.
  const isReplayable = !item.isWebSocket && !item.isPending && !item.isServerSide;
  const isRevealing = typeof revealIndex === 'number';
  const requestError = getCallFailure(item);
  // A failed transport is an error, not merely an unparsed body.
  const isFailedHttp = isHttpFailure(item);
  // Warning rows already colour their meta cells; two tints would race on source order.
  const slowness = item.isWarning ? Slowness.Normal : getSlowness(item);
  const { EditRequestModal, isEditRequestModalVisible, showEditRequestModal, hideEditRequestModal } =
    useEditRequestModal();
  const { addRuleFromRequest } = useInterceptorContext();
  const [isRuleAdded, setIsRuleAdded] = useState<boolean>(false);

  useEffect(() => {
    if (isSelected) {
      rowRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isSelected]);

  const renderCellContent = (field: ResizableColumn) => {
    if (field === SortField.Waterfall) {
      return <Waterfall item={item} timeline={timeline} now={now} />;
    }

    if (item.isPending) {
      return field === SortField.Status ? <span className={styles.isPendingStatus}>Pending</span> : '';
    }

    if (item.isWebSocket) {
      return '';
    }

    if (field === SortField.Status) {
      const status = Math.ceil(item.response.status);

      return <span className={styles[getStatusTone(status)]}>{status}</span>;
    }

    if (field === SortField.Size) {
      // Display only - sorting still compares the raw byte count.
      return formatSize(item.response.content.size);
    }

    return Math.ceil(item.time);
  };

  // One line per call: the error, or else the endpoint, follows the method.
  const renderSecondary = () => {
    if (requestError) {
      return (
        <span className={styles.errorLine} title={`${getErrorSummary(item)}\n${item.request.url}`}>
          {requestError.code && <span className={styles.errorCode}>{requestError.code}</span>}
          <span className={styles.errorMessage}>{requestError.message}</span>
        </span>
      );
    }

    if (!showRequestUrl) {
      return null;
    }

    return (
      <span className={styles.url} title={item.request.url}>
        {getShortUrl(item.request.url)}
      </span>
    );
  };

  const handleClick = () => {
    setSelected(item);
  };

  const handleResendButtonClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    showEditRequestModal();
  };

  const handleAddInterceptorRuleClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    addRuleFromRequest(item);
    setIsRuleAdded(true);

    setTimeout(() => {
      setIsRuleAdded(false);
    }, 700);
  };

  return (
    <div
      ref={rowRef}
      className={cn(styles.requestWrapper, {
        [styles.isRevealing]: isRevealing,
        [styles.isSelected]: isSelected,
        [styles.isPendingRow]: item.isPending,
        [styles.error]: item.isError || isFailedHttp,
        [styles.responseNotParsed]: item.isWarning && !isFailedHttp
      })}
      style={
        isRevealing ? { animationDelay: `${Math.min(revealIndex, maxStaggeredRows) * rowStaggerMs}ms` } : undefined
      }
      onClick={handleClick}
    >
      <div className={styles.methodWrapper}>
        {item.isWebSocket && (
          <span
            className={styles.direction}
            title={item.websocketMessageType === 'income' ? 'Received over WebSocket' : 'Sent over WebSocket'}
          >
            {item.websocketMessageType === 'income' ? '↓' : '↑'}
          </span>
        )}
        {item.isIntercepted && (
          <span className={cn(styles.tag, styles.isMock)} title="Answered by an interceptor rule">
            Mock
          </span>
        )}
        {item.isServerSide && (
          <span className={styles.tag} title="Called by the server while answering a request, not by the browser">
            Server
          </span>
        )}
        <span className={styles.methodLabel} title={getRequestLabel(item)} data-method-label>
          {getRequestLabel(item)}
        </span>
        {showCorsBadge && item.isCors && (
          <span className={styles.tag} title="Cross-origin: sent to another origin than the page that made it">
            CORS
          </span>
        )}
        {renderSecondary()}
        <div className={styles.rowActions} onClick={(e) => e.stopPropagation()}>
          <CopyButton text={getRequestLabel(item)} hint="Copy method name" className={styles.rowActionButton} />
          {isReplayable && (
            <Button title="Resend request" onClick={handleResendButtonClick} className={styles.rowActionButton}>
              <Icon type={IconType.Update}></Icon>
            </Button>
          )}
          {isReplayable && (
            <Button
              title="Mock this response"
              onClick={handleAddInterceptorRuleClick}
              className={cn(styles.rowActionButton, { [styles.isRuleAdded]: isRuleAdded })}
            >
              <Icon type={IconType.Interceptor}></Icon>
            </Button>
          )}
        </div>
      </div>
      <div className={styles.meta}>
        {visibleColumns.map((field) => (
          <div
            key={field}
            className={cn({
              [styles.waterfallCell]: field === SortField.Waterfall,
              [styles.isSlow]: field === SortField.Time && slowness === Slowness.Slow,
              [styles.isVerySlow]: field === SortField.Time && slowness === Slowness.VerySlow
            })}
            style={getColumnWidthStyle(field)}
          >
            {renderCellContent(field)}
          </div>
        ))}
      </div>
      {isEditRequestModalVisible && (
        <EditRequestModal isVisible={isEditRequestModalVisible} item={item} close={hideEditRequestModal} />
      )}
    </div>
  );
};

export default Request;
