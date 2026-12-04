import React, { useEffect, useMemo, useRef, useState } from 'react';
import cn from 'classnames';
import Button from '~/components/common/Button';
import Icon, { IconType } from '~/components/common/Icon';
import Portal from '~/components/common/Portal';
import { useInterceptorContext } from '~/logic/Interceptor/InterceptorContext';
import { IInterceptorRule, InterceptorResponseType } from '~/logic/Interceptor/IInterceptorRule';
import { RuleIssue, getRuleIssue } from '~/logic/Interceptor/rules';
import { formatDuration } from '~/logic/HTTPArchive/summary';
import RuleEditor from './RuleEditor';
import useCapturedCalls, { ISuggestion } from './useCapturedCalls';
import styles from './interceptor.scss';

interface IComponentProps {
  onClose: () => void;
}

const pluralRules = (count: number) => `${count} rule${count === 1 ? '' : 's'}`;

const getMasterState = (isEnabled: boolean, liveCount: number): { tone: string; label: string; title: string } => {
  if (!isEnabled) {
    return { tone: 'off', label: 'Off', title: 'Every request goes to the network as usual' };
  }

  if (!liveCount) {
    return { tone: 'warning', label: 'On · no rule ready', title: 'Give a rule a method and valid JSON' };
  }

  return {
    tone: 'live',
    label: `Armed · ${pluralRules(liveCount)}`,
    title: 'Matching calls are answered here and never reach the network'
  };
};

const getRuleTone = (rule: IInterceptorRule, issue: RuleIssue, isMasterOn: boolean): string => {
  if (!rule.isEnabled) return 'off';
  if (issue) return 'warning';

  return isMasterOn ? 'live' : 'ready';
};

const getRuleSummary = (rule: IInterceptorRule): string =>
  [
    rule.responseType === InterceptorResponseType.Error ? 'error' : 'result',
    String(rule.status),
    rule.delay ? formatDuration(rule.delay) : '',
    rule.url ? `url ∋ ${rule.url}` : ''
  ]
    .filter(Boolean)
    .join(' · ');

const Interceptor = ({ onClose }: IComponentProps) => {
  const { rules, isEnabled, setIsEnabled, addRule, addRuleFromRequest, updateRule, duplicateRule, removeRule } =
    useInterceptorContext();
  const [selectedId, setSelectedId] = useState<string>(rules[rules.length - 1]?.id ?? null);
  const [query, setQuery] = useState<string>('');
  const knownIdsRef = useRef<string[]>(rules.map((rule) => rule.id));
  const { suggestions, getReach } = useCapturedCalls(rules);
  const issues = useMemo(() => rules.map((rule, index) => getRuleIssue(rules, index)), [rules]);
  const liveCount = rules.filter((rule, index) => rule.isEnabled && issues[index] === RuleIssue.None).length;
  const master = getMasterState(isEnabled, liveCount);
  const selectedIndex = rules.findIndex((rule) => rule.id === selectedId);
  const selected = selectedIndex === -1 ? null : rules[selectedIndex];
  const visibleRules = rules.filter(
    (rule) => !query || `${rule.method} ${rule.url}`.toLowerCase().includes(query.toLowerCase())
  );

  // A rule that appears - added here, duplicated, or seeded from a row's mock
  // button - is the one you want to edit. A removed selection falls back to
  // its neighbour.
  useEffect(() => {
    const ids = rules.map((rule) => rule.id);
    const added = ids.find((id) => !knownIdsRef.current.includes(id));

    if (added) {
      setSelectedId(added);
    } else if (selectedId && !ids.includes(selectedId)) {
      const previousIndex = knownIdsRef.current.indexOf(selectedId);

      setSelectedId(ids[Math.min(Math.max(previousIndex, 0), ids.length - 1)] ?? null);
    }

    knownIdsRef.current = ids;
  }, [rules]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      // The list's own Escape listens on document.
      e.stopPropagation();
      onClose();
    }
  };

  const renderSuggestions = (isLarge = false) =>
    !!suggestions.length && (
      <div className={cn(styles.suggestions, { [styles.isLarge]: isLarge })}>
        <p className={styles.sidebarTitle}>From this session</p>
        {suggestions.map(({ method, call, count }: ISuggestion) => (
          <button
            key={method}
            type="button"
            className={styles.suggestion}
            title={`Create a rule answering ${method} with its last real response`}
            onClick={() => addRuleFromRequest(call)}
          >
            <span className={styles.suggestionPlus} aria-hidden="true" />
            <span className={styles.suggestionMethod}>{method}</span>
            <span className={styles.suggestionCount}>×{count}</span>
          </button>
        ))}
      </div>
    );

  return (
    <Portal>
      {/* Escape is handled on the page wrapper so it works from any field inside. */}
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        className={cn(styles.interceptorWrapper, { [styles.isArmed]: master.tone === 'live' })}
        onKeyDown={handleKeyDown}
      >
        <header className={styles.pageHeader}>
          <span className={styles.pageTitle}>
            <span className={styles.titleMark} aria-hidden="true">
              <Icon type={IconType.Interceptor} />
            </span>
            <span className={styles.pageTitleText}>Response Interceptor</span>
          </span>
          <label className={cn(styles.master, styles[master.tone])} title={master.title}>
            <input
              type="checkbox"
              name="interceptorEnabled"
              checked={isEnabled}
              onChange={(e) => setIsEnabled(e.target.checked)}
            />
            <span className={styles.switchTrack} aria-hidden="true" />
            <span className={styles.masterLabel}>
              <span className={styles.stateDot} aria-hidden="true" />
              {master.label}
            </span>
          </label>
          <Button className={styles.closeButton} title="Close (Esc)" onClick={onClose}>
            <Icon type={IconType.Close} />
          </Button>
        </header>

        <div className={styles.workspace}>
          <aside className={styles.sidebar} aria-label="Rules">
            <div className={styles.sidebarTop}>
              <input
                className={styles.search}
                placeholder={rules.length ? `Search ${pluralRules(rules.length)}` : 'No rules yet'}
                aria-label="Search rules"
                value={query}
                disabled={!rules.length}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                type="button"
                className={styles.addButton}
                title="New rule"
                aria-label="New rule"
                onClick={addRule}
              />
            </div>
            <div className={styles.sidebarScroll}>
              {!!rules.length && <p className={styles.sidebarTitle}>Rules · first match wins</p>}
              <ul className={styles.ruleList}>
                {visibleRules.map((rule) => {
                  const index = rules.indexOf(rule);
                  const issue = issues[index];
                  const tone = getRuleTone(rule, issue, isEnabled);

                  return (
                    <li key={rule.id}>
                      <button
                        type="button"
                        className={cn(styles.ruleItem, styles[tone], { [styles.isSelected]: rule.id === selectedId })}
                        aria-current={rule.id === selectedId}
                        onClick={() => setSelectedId(rule.id)}
                      >
                        <span className={styles.stateDot} aria-hidden="true" />
                        <span className={styles.ruleItemText}>
                          <span className={cn(styles.ruleItemMethod, { [styles.isUntitled]: !rule.method })}>
                            {rule.method || 'Untitled rule'}
                          </span>
                          <span className={styles.ruleItemMeta}>{issue || getRuleSummary(rule)}</span>
                        </span>
                        {rule.responseType === InterceptorResponseType.Error && (
                          <span className={styles.errorFlag}>ERR</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {!!query && !visibleRules.length && <p className={styles.sidebarEmpty}>No rule matches “{query}”.</p>}
              {!!rules.length && renderSuggestions()}
            </div>
          </aside>

          <main className={styles.main}>
            {selected ? (
              <RuleEditor
                key={selected.id}
                rule={selected}
                issue={issues[selectedIndex]}
                reach={getReach(selected)}
                isMasterOn={isEnabled}
                onChange={updateRule}
                onDuplicate={duplicateRule}
                onRemove={removeRule}
                onTurnOn={() => setIsEnabled(true)}
              />
            ) : (
              <div className={styles.welcome}>
                <span className={styles.welcomeMark} aria-hidden="true">
                  <Icon type={IconType.Interceptor} />
                </span>
                <h2 className={styles.welcomeTitle}>Answer any JSON-RPC method yourself</h2>
                <p className={styles.welcomeText}>
                  A rule matches a method and returns your result or error - with any status and delay - without
                  touching the server. Test empty states, failures and slow calls in seconds.
                </p>
                <button type="button" className={styles.primaryButton} onClick={addRule}>
                  New rule
                </button>
                {renderSuggestions(true)}
                {!suggestions.length && (
                  <p className={styles.welcomeHint}>
                    Tip: use the mock button on any row to start from its real response.
                  </p>
                )}
              </div>
            )}
          </main>
        </div>

        <p className={styles.hint}>
          <span className={styles.hintIcon} aria-hidden="true">
            i
          </span>
          <span>
            Matched calls are answered locally and never reach the network - in this tab only, and only while DevTools
            is open. <code>fetch</code> only: XHR, WebSocket and worker requests are unaffected.
          </span>
        </p>
      </div>
    </Portal>
  );
};

export default Interceptor;
