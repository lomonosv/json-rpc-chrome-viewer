import React from 'react';
import cn from 'classnames';
import { ListView } from '~/logic/SettingsContext/ListView';
import { ViewMode } from '~/logic/SettingsContext/ViewMode';
import { ExtensionTheme } from '~/logic/SettingsContext/Theme';
import styles from './previews.scss';

// Small schematics for the tile pickers. Pure CSS shapes, no copy, so they
// read at a glance in either theme.

const lines = (count: number, className = styles.line) =>
  Array.from({ length: count }, (_, index) => <span key={index} className={className} />);

export const listViewPreviews: Record<ListView, React.ReactNode> = {
  [ListView.Table]: <span className={styles.table}>{lines(5)}</span>,
  [ListView.Inspector]: (
    <span className={styles.inspector}>
      {lines(2)}
      <span className={styles.card} />
      {lines(1)}
    </span>
  ),
  [ListView.Conversation]: (
    <span className={styles.conversation}>
      <span className={styles.bubbleLeft} />
      <span className={styles.bubbleRight} />
      <span className={styles.bubbleLeft} />
      <span className={styles.bubbleRight} />
    </span>
  ),
  [ListView.Timeline]: (
    <span className={styles.timeline}>
      <span style={{ marginLeft: '4%', width: '30%' }} />
      <span style={{ marginLeft: '22%', width: '42%' }} />
      <span style={{ marginLeft: '40%', width: '18%' }} />
      <span style={{ marginLeft: '58%', width: '36%' }} />
    </span>
  )
};

const listPane = <span className={styles.pane}>{lines(4)}</span>;
const detailPane = <span className={cn(styles.pane, styles.detail)} />;

export const viewModePreviews: Record<ViewMode, React.ReactNode> = {
  [ViewMode.Auto]: <span className={styles.auto}>A</span>,
  [ViewMode.Panes]: (
    <span className={styles.row}>
      {listPane}
      {detailPane}
    </span>
  ),
  [ViewMode.Stacked]: (
    <span className={styles.column}>
      {listPane}
      {detailPane}
    </span>
  ),
  [ViewMode.Drawer]: (
    <span className={styles.drawer}>
      {listPane}
      {detailPane}
    </span>
  ),
  [ViewMode.DrillDown]: <span className={styles.column}>{detailPane}</span>,
  [ViewMode.Accordion]: (
    <span className={styles.column}>
      {lines(2)}
      {detailPane}
      {lines(1)}
    </span>
  )
};

export const themePreviews: Record<ExtensionTheme, React.ReactNode> = {
  [ExtensionTheme.System]: (
    <span className={styles.themeSplit}>
      <span className={styles.themeLight}>{lines(3, styles.themeLine)}</span>
      <span className={styles.themeDark}>{lines(3, styles.themeLine)}</span>
    </span>
  ),
  [ExtensionTheme.Light]: <span className={styles.themeLight}>{lines(3, styles.themeLine)}</span>,
  [ExtensionTheme.Dark]: <span className={styles.themeDark}>{lines(3, styles.themeLine)}</span>
};
