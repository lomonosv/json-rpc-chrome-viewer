import React, { useEffect, useState } from 'react';
import { PanelEvent } from '~/logic/common/panelEvents';
import Button from '~/components/common/Button';
import Icon, { IconType } from '~/components/common/Icon';
import Settings from '~/components/Settings';
import styles from './settingsButton.scss';

const SettingsButton = () => {
  const [isSettingsModalVisible, setIsSettingsModalVisible] = useState(false);

  const handleSettingsModalShow = () => {
    setIsSettingsModalVisible(true);
  };

  const handleSettingsModalHide = () => {
    setIsSettingsModalVisible(false);
  };

  // The command palette opens Settings without owning this state.
  useEffect(() => {
    window.addEventListener(PanelEvent.OpenSettings, handleSettingsModalShow);

    return () => window.removeEventListener(PanelEvent.OpenSettings, handleSettingsModalShow);
  }, []);

  return (
    <>
      <Button onClick={handleSettingsModalShow} className={styles.settingsButton} title="Settings">
        <Icon className={styles.settingsIcon} type={IconType.Settings} />
      </Button>
      {isSettingsModalVisible && <Settings onClose={handleSettingsModalHide} />}
    </>
  );
};

export default SettingsButton;
