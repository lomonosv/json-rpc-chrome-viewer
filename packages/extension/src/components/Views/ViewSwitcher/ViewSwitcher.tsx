import React from 'react';
import cn from 'classnames';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { ListView, listViewDescriptions, listViewLabels } from '~/logic/SettingsContext/ListView';
import { PanelEvent, emitPanelEvent } from '~/logic/common/panelEvents';
import Icon, { IconType } from '~/components/common/Icon';
import styles from './viewSwitcher.scss';

const icons: Record<ListView, IconType> = {
  [ListView.Table]: IconType.ViewTable,
  [ListView.Inspector]: IconType.ViewInspector,
  [ListView.Conversation]: IconType.ViewConversation,
  [ListView.Timeline]: IconType.ViewTimeline
};

const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.userAgent);
export const commandShortcut = isMac ? '⌘K' : 'Ctrl+K';

const ViewSwitcher = () => {
  const { listView, setListView } = useSettingsContext();

  return (
    <div className={styles.viewSwitcher}>
      <div className={styles.segment} role="group" aria-label="List style">
        {Object.values(ListView).map((view) => (
          <button
            key={view}
            type="button"
            className={cn(styles.option, { [styles.isActive]: view === listView })}
            aria-pressed={view === listView}
            aria-label={listViewLabels[view]}
            title={`${listViewLabels[view]} - ${listViewDescriptions[view]}`}
            onClick={() => setListView(view)}
          >
            <Icon className={styles.icon} type={icons[view]} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.command}
        title={`Command palette (${commandShortcut})`}
        aria-label="Command palette"
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        onClick={() => emitPanelEvent(PanelEvent.OpenCommandPalette)}
      >
        <Icon className={styles.icon} type={IconType.Command} />
      </button>
    </div>
  );
};

export default ViewSwitcher;
