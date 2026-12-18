import React, { useEffect, useRef } from 'react';
import cn from 'classnames';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { ViewMode } from '~/logic/SettingsContext/ViewMode';
import { ListView } from '~/logic/SettingsContext/ListView';
import useEffectiveViewMode from '~/logic/common/useEffectiveViewMode';
import RequestList from '~/components/RequestList';
import RequestDetail from '~/components/RequestDetail';
import Toolbar from '~/components/Toolbar';
import Header from '~/components/common/Header';
import InspectorView from '~/components/Views/Inspector/InspectorView';
import ConversationView from '~/components/Views/Conversation/ConversationView';
import TimelineView from '~/components/Views/Timeline/TimelineView';
import CommandPalette from '~/components/Views/CommandPalette/CommandPalette';
import ZeroCase from './ZeroCase';
import DrillDownNav from './DrillDownNav';
import styles from './layout.scss';

const Layout = () => {
  const layoutRef = useRef<HTMLDivElement>(null);
  const { selected, requests, serverRequestsCount, clearSelection } = useRequestContext();
  const hasRows = !!requests.length || !!serverRequestsCount;
  const { isDarkTheme, listView } = useSettingsContext();
  const isTable = listView === ListView.Table;
  const viewMode = useEffectiveViewMode();

  useEffect(() => {
    const body = document.getElementsByTagName('body')[0];
    body.classList.remove('isDark');

    if (isDarkTheme) {
      body.classList.add('isDark');
    }
  }, [isDarkTheme]);

  useEffect(() => {
    // Escape closes the selection in every style and layout.
    if (!selected) {
      return undefined;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      // A dialog portalled outside the layout owns its own Escape.
      const isInLayout = e.target === document.body || layoutRef.current.contains(e.target as Node);

      if (e.key === 'Escape' && isInLayout) {
        clearSelection();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selected]);

  const renderDetail = () => {
    if (!selected) {
      return null;
    }

    if (viewMode === ViewMode.Stacked) {
      return (
        <div className={styles.bottomContainer}>
          <RequestDetail isAlwaysTabbed />
        </div>
      );
    }

    if (viewMode === ViewMode.DrillDown) {
      return (
        <div className={styles.drillDown}>
          <DrillDownNav />
          <RequestDetail isClosable={false} />
        </div>
      );
    }

    return (
      <div className={styles.rightSideContainer}>
        <RequestDetail />
      </div>
    );
  };

  return (
    <div ref={layoutRef} className={styles.layoutWrapper}>
      <Header className={styles.toolbarHeader}>
        <Toolbar />
      </Header>
      <CommandPalette />
      <div
        className={cn(styles.layoutContainer, {
          [styles.isStacked]: isTable && viewMode === ViewMode.Stacked
        })}
      >
        {!hasRows && <ZeroCase />}
        {hasRows && listView === ListView.Inspector && <InspectorView />}
        {hasRows && listView === ListView.Conversation && <ConversationView />}
        {hasRows && listView === ListView.Timeline && <TimelineView />}
        {hasRows && isTable && (
          <>
            <RequestList
              className={cn(styles.leftSideContainer, {
                [styles.isBesideDetail]: !!selected && viewMode === ViewMode.Panes
              })}
            />
            {renderDetail()}
          </>
        )}
      </div>
    </div>
  );
};

export default Layout;
