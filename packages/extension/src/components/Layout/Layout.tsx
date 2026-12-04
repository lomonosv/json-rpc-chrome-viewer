import React, { useEffect, useRef } from 'react';
import cn from 'classnames';
import { Resizable, ResizeCallback } from 're-resizable';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { useCacheContext } from '~/logic/CacheContext/CacheContext';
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
import InspectorOffer from '~/components/Views/InspectorOffer/InspectorOffer';
import ZeroCase from './ZeroCase';
import DrillDownNav from './DrillDownNav';
import styles from './layout.scss';

const minDrawerWidth = 280;

const Layout = () => {
  const layoutRef = useRef<HTMLDivElement>(null);
  const { selected, requests, serverRequestsCount, clearSelection } = useRequestContext();
  const hasRows = !!requests.length || !!serverRequestsCount;
  const { isDarkTheme, listView } = useSettingsContext();
  const isTable = listView === ListView.Table;
  const { drawerWidth, updateDrawerWidth } = useCacheContext();
  const viewMode = useEffectiveViewMode();
  const isOverlay = viewMode === ViewMode.Drawer || viewMode === ViewMode.DrillDown;
  // Every in-place style closes on Escape, like the table's overlay layouts.
  const closesOnEscape = isTable ? isOverlay : true;

  useEffect(() => {
    const body = document.getElementsByTagName('body')[0];
    body.classList.remove('isDark');

    if (isDarkTheme) {
      body.classList.add('isDark');
    }
  }, [isDarkTheme]);

  useEffect(() => {
    if (!closesOnEscape || !selected) {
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
  }, [closesOnEscape, selected]);

  const handleDrawerResizeStop: ResizeCallback = (event, direction, elementRef) => {
    updateDrawerWidth(elementRef.offsetWidth);
  };

  const renderDetail = () => {
    if (!selected || viewMode === ViewMode.Accordion) {
      return null;
    }

    if (viewMode === ViewMode.Stacked) {
      return (
        <div className={styles.bottomContainer}>
          <RequestDetail isAlwaysTabbed />
        </div>
      );
    }

    if (viewMode === ViewMode.Drawer) {
      return (
        <Resizable
          className={styles.drawer}
          enable={{
            top: false,
            right: false,
            bottom: false,
            left: true,
            topRight: false,
            bottomRight: false,
            bottomLeft: false,
            topLeft: false
          }}
          minWidth={minDrawerWidth}
          maxWidth="90%"
          defaultSize={{
            width: drawerWidth,
            height: '100%'
          }}
          onResizeStop={handleDrawerResizeStop}
          handleClasses={{
            left: styles.drawerResizeHandle
          }}
        >
          <RequestDetail />
        </Resizable>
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
      <InspectorOffer />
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
