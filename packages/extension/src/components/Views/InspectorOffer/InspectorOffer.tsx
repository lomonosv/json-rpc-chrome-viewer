import React from 'react';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { ListView } from '~/logic/SettingsContext/ListView';
import Icon, { IconType } from '~/components/common/Icon';
import { commandShortcut } from '../ViewSwitcher/ViewSwitcher';
import styles from './inspectorOffer.scss';

/**
 * Offers the Inspector style once instead of switching anyone's panel under
 * them. Either answer is stored (settings_inspectorOfferDone), and so is
 * picking any style yourself, so it never returns.
 */
const InspectorOffer = () => {
  const { isInspectorOfferVisible, setListView, dismissInspectorOffer } = useSettingsContext();

  if (!isInspectorOfferVisible) {
    return null;
  }

  return (
    <div className={styles.offer} role="region" aria-label="New list style">
      <Icon className={styles.icon} type={IconType.ViewInspector} />
      <p className={styles.text}>
        <strong>Try the Inspector.</strong> A calmer list where the selected call opens in place, with its timing - and{' '}
        <kbd className={styles.kbd}>{commandShortcut}</kbd> to jump anywhere. Conversation and Timeline are in the
        switcher too.
      </p>
      <button type="button" className={styles.primary} onClick={() => setListView(ListView.Inspector)}>
        Switch to Inspector
      </button>
      <button type="button" className={styles.secondary} onClick={dismissInspectorOffer}>
        Keep the table
      </button>
    </div>
  );
};

export default InspectorOffer;
