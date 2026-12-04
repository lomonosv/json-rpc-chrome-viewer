import React, { useEffect, useMemo, useRef, useState } from 'react';
import cn from 'classnames';
import Portal from '~/components/common/Portal';
import { PanelEvent } from '~/logic/common/panelEvents';
import useCommands, { ICommand, scoreCommand } from './useCommands';
import styles from './commandPalette.scss';

/**
 * One place to reach everything, in every list style: jump to a method, switch
 * style, flip the include toggles, mock or copy the selected call. Opened by
 * Cmd/Ctrl+K or the toolbar button.
 */
const CommandPalette = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const commands = useCommands();

  useEffect(() => {
    const open = () => {
      setQuery('');
      setActiveIndex(0);
      setIsOpen(true);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open();
      }
    };

    window.addEventListener(PanelEvent.OpenCommandPalette, open);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener(PanelEvent.OpenCommandPalette, open);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  const results = useMemo(
    () =>
      commands
        .map((command, order) => ({ command, order, score: scoreCommand(command, query) }))
        .filter(({ score }) => score !== -1)
        .sort((a, b) => (query ? a.score - b.score : 0) || a.order - b.order)
        .map(({ command }) => command),
    [commands, query]
  );

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) {
    return null;
  }

  const close = () => setIsOpen(false);

  const run = (command: ICommand) => {
    close();
    command.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Kept here: the list's own ↑/↓ and the layouts' Escape listen on document.
    e.stopPropagation();

    if (e.key === 'Escape') {
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((index) => (results.length ? (index + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((index) => (results.length ? (index - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      run(results[activeIndex]);
    }
  };

  return (
    <Portal>
      <div className={styles.overlay} onMouseDown={close}>
        {/* The dialog owns the keys so they work whether the input or an option has focus. */}
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <div
          className={styles.palette}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          onMouseDown={(e) => e.stopPropagation()}
          onKeyDown={handleKeyDown}
        >
          <div className={styles.searchRow}>
            <span className={styles.searchIcon} aria-hidden="true" />
            <input
              ref={inputRef}
              className={styles.input}
              value={query}
              placeholder="Jump to a method, switch view, run a command…"
              aria-label="Command"
              aria-controls="command-palette-list"
              aria-activedescendant={results[activeIndex] ? `command-${results[activeIndex].id}` : undefined}
              role="combobox"
              aria-expanded="true"
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
            />
            <kbd className={styles.kbd}>Esc</kbd>
          </div>
          <div ref={listRef} id="command-palette-list" className={styles.list} role="listbox">
            {!results.length && <p className={styles.empty}>Nothing matches “{query}”.</p>}
            {results.map((command, index) => (
              <React.Fragment key={command.id}>
                {(index === 0 || results[index - 1].section !== command.section) && (
                  <p className={styles.section}>{command.section}</p>
                )}
                <button
                  type="button"
                  id={`command-${command.id}`}
                  data-index={index}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={cn(styles.command, { [styles.isActive]: index === activeIndex })}
                  onMouseMove={() => index !== activeIndex && setActiveIndex(index)}
                  onClick={() => run(command)}
                >
                  {command.isOn !== undefined && (
                    <span className={cn(styles.state, { [styles.isOn]: command.isOn })} aria-hidden="true" />
                  )}
                  <span
                    className={cn(styles.label, {
                      [styles.isMono]: command.isMono,
                      [styles.isError]: command.tone === 'error'
                    })}
                  >
                    {command.label}
                  </span>
                  {command.hint && <span className={styles.hint}>{command.hint}</span>}
                </button>
              </React.Fragment>
            ))}
          </div>
          <div className={styles.footer}>
            <span>
              <kbd className={styles.kbd}>↑</kbd>
              <kbd className={styles.kbd}>↓</kbd> move
            </span>
            <span>
              <kbd className={styles.kbd}>↵</kbd> run
            </span>
          </div>
        </div>
      </div>
    </Portal>
  );
};

export default CommandPalette;
