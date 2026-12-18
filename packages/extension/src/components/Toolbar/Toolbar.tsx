import React, { ChangeEventHandler, useEffect, useRef } from 'react';
import cn from 'classnames';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { SearchScope, searchScopeOptions } from '~/logic/HTTPArchive/SearchScope';
import Button from '~/components/common/Button';
import InterceptorButton from '~/components/Interceptor';
import SettingsButton from '~/components/common/SettingsButton';
import Input, { Type } from '~/components/common/Input';
import Select from '~/components/common/Select';
import Icon, { IconType } from '~/components/common/Icon';
import useToolbarFit from './useToolbarFit';
import styles from './toolbar.scss';

// Deliberately short: clear, one search field, Keep log, then the two pages.
// The include toggles live in Settings → Capture (and the command palette); the
// footer says when one of them is hiding calls.
const Toolbar = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const preserveLogRef = useRef<HTMLInputElement>(null);
  const visibleOptionalCount = useToolbarFit(sectionRef, inputRef, [preserveLogRef]);
  const { filter, clear, setFilter } = useRequestContext();
  const { preserveLog, setPreserveLog, searchScope, setSearchScope, caseSensitiveSearch, setCaseSensitiveSearch } =
    useSettingsContext();

  const handleFilterChange: ChangeEventHandler<HTMLInputElement> = (e) => {
    setFilter(e.target.value);
  };

  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // The first Escape clears the filter; with it empty, Escape closes the selection.
    if (e.key === 'Escape' && filter) {
      e.nativeEvent.stopImmediatePropagation();
      setFilter('');
    }
  };

  const handleSearchScopeChange: ChangeEventHandler<HTMLSelectElement> = (e) => {
    setSearchScope(e.target.value as SearchScope);
  };

  const handlePreserveLogChange: ChangeEventHandler<HTMLInputElement> = (e) => {
    setPreserveLog(e.target.checked);
  };

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className={styles.toolbarContainer}>
      <div ref={sectionRef} className={styles.toolbarSection}>
        <Button onClick={clear} className={styles.toolButton} title="Clear list">
          <Icon className={styles.toolIcon} type={IconType.Clear} />
        </Button>
        <div className={styles.search}>
          <span className={styles.searchIcon} aria-hidden="true" />
          <input
            ref={inputRef}
            name="filter"
            type="text"
            aria-label="Filter"
            placeholder="Filter"
            autoComplete="off"
            spellCheck={false}
            className={styles.searchInput}
            value={filter}
            onChange={handleFilterChange}
            onKeyDown={handleFilterKeyDown}
          />
          {!!filter && (
            <button
              type="button"
              className={styles.searchClear}
              title="Clear filter"
              aria-label="Clear filter"
              onClick={() => {
                setFilter('');
                inputRef.current?.focus();
              }}
            >
              <Icon className={styles.searchClearIcon} type={IconType.Close} />
            </button>
          )}
          <Select
            name="searchScope"
            title="Search in"
            className={styles.scope}
            value={searchScope}
            options={searchScopeOptions}
            onChange={handleSearchScopeChange}
          />
          <button
            type="button"
            className={cn(styles.caseToggle, { [styles.isOn]: caseSensitiveSearch })}
            title="Match case"
            aria-label="Match case"
            aria-pressed={caseSensitiveSearch}
            onClick={() => setCaseSensitiveSearch(!caseSensitiveSearch)}
          >
            Aa
          </button>
        </div>
        <Input
          name="preserveLog"
          ref={preserveLogRef}
          label="Keep log"
          title="Keep the list across page navigations"
          wrapperClassName={cn(styles.keepLog, { [styles.isOverflowing]: visibleOptionalCount < 1 })}
          type={Type.Checkbox}
          checked={preserveLog}
          onChange={handlePreserveLogChange}
        />
      </div>
      <div className={styles.toolbarSection}>
        <InterceptorButton />
        <SettingsButton />
      </div>
    </div>
  );
};

export default Toolbar;
