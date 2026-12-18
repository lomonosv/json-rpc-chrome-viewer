import React, { ChangeEventHandler } from 'react';
import cn from 'classnames';
import JsonTextarea from '~/components/common/JsonTextarea';
import {
  IInterceptorRule,
  InterceptorResponseType,
  interceptorResponseTypeOptions
} from '~/logic/Interceptor/IInterceptorRule';
import { RuleIssue, errorTemplate, formatRuleBody, isValidRuleBody } from '~/logic/Interceptor/rules';
import { IRuleReach } from './useCapturedCalls';
import styles from './interceptor.scss';

interface IComponentProps {
  rule: IInterceptorRule;
  issue: RuleIssue;
  reach: IRuleReach;
  isMasterOn: boolean;
  onChange: (id: string, patch: Partial<IInterceptorRule>) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onTurnOn: () => void;
}

const toNumber = (value: string, fallback: number): number => {
  const parsed = parseInt(value, 10);

  return Number.isNaN(parsed) ? fallback : parsed;
};

const getState = (rule: IInterceptorRule, issue: RuleIssue, isMasterOn: boolean): { tone: string; text: string } => {
  if (!rule.isEnabled) return { tone: 'off', text: 'Rule is off' };
  if (issue) return { tone: 'warning', text: issue };
  if (!isMasterOn) return { tone: 'ready', text: 'Ready' };

  return { tone: 'live', text: 'Answering matching calls' };
};

const getReachText = ({ matched, mocked }: IRuleReach): string => {
  if (!matched) return 'no captured call matches yet';

  const covers = `covers ${matched} captured ${matched === 1 ? 'call' : 'calls'}`;

  return mocked ? `${covers}, ${mocked} already mocked` : covers;
};

// One plain form: method, where it applies, what it answers. Everything a rule
// can do is visible at once; nothing is behind a preset or a preview.
const RuleEditor = ({ rule, issue, reach, isMasterOn, onChange, onDuplicate, onRemove, onTurnOn }: IComponentProps) => {
  const isBodyValid = isValidRuleBody(rule.body);
  const isError = rule.responseType === InterceptorResponseType.Error;
  const state = getState(rule, issue, isMasterOn);
  const fieldId = (field: string) => `rule-${field}`;
  const change = (patch: Partial<IInterceptorRule>) => onChange(rule.id, patch);
  const hasErrorShape = isBodyValid && /"code"\s*:/.test(rule.body);

  const handleMethodChange: ChangeEventHandler<HTMLInputElement> = (e) => change({ method: e.target.value });
  const handleUrlChange: ChangeEventHandler<HTMLInputElement> = (e) => change({ url: e.target.value });
  const handleStatusChange: ChangeEventHandler<HTMLInputElement> = (e) =>
    change({ status: toNumber(e.target.value, 200) });
  const handleDelayChange: ChangeEventHandler<HTMLInputElement> = (e) => change({ delay: toNumber(e.target.value, 0) });
  const handleBodyChange: ChangeEventHandler<HTMLTextAreaElement> = (e) => change({ body: e.target.value });
  const handleResponseTypeChange: ChangeEventHandler<HTMLInputElement> = (e) =>
    change({ responseType: e.target.value as InterceptorResponseType });

  return (
    <section className={styles.editor} aria-label={`Rule ${rule.method || 'untitled'}`}>
      <header className={styles.editorHeader}>
        <label className={styles.switch} title={rule.isEnabled ? 'Disable rule' : 'Enable rule'}>
          <input
            type="checkbox"
            name={fieldId('isEnabled')}
            checked={rule.isEnabled}
            onChange={(e) => change({ isEnabled: e.target.checked })}
          />
          <span className={styles.switchTrack} aria-hidden="true" />
          <span className={styles.visuallyHidden}>Enable rule</span>
        </label>
        <label className={styles.methodField} htmlFor={fieldId('method')}>
          <span className={styles.visuallyHidden}>Method</span>
          <input
            id={fieldId('method')}
            className={styles.methodInput}
            placeholder="method.name or glob*"
            value={rule.method}
            spellCheck={false}
            autoComplete="off"
            onChange={handleMethodChange}
          />
        </label>
        <span className={styles.editorActions}>
          <button type="button" className={styles.textButton} onClick={() => onDuplicate(rule.id)}>
            Duplicate
          </button>
          <button type="button" className={cn(styles.textButton, styles.isDanger)} onClick={() => onRemove(rule.id)}>
            Delete
          </button>
        </span>
      </header>

      <p className={cn(styles.status, styles[state.tone])}>
        <span className={styles.stateDot} aria-hidden="true" />
        <span>
          {state.text} · {getReachText(reach)}
        </span>
        {!isMasterOn && (
          <>
            <span className={styles.statusMuted}>· interception is off</span>
            <button type="button" className={styles.linkButton} onClick={onTurnOn}>
              Turn on
            </button>
          </>
        )}
      </p>

      <div className={styles.editorScroll}>
        <div className={styles.fields}>
          <label className={cn(styles.field, styles.isWide)} htmlFor={fieldId('url')}>
            <span className={styles.fieldLabel}>URL contains</span>
            <input
              id={fieldId('url')}
              className={styles.textInput}
              placeholder="any url"
              value={rule.url}
              spellCheck={false}
              autoComplete="off"
              onChange={handleUrlChange}
            />
          </label>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Respond with</span>
            <div className={styles.segmented} role="radiogroup" aria-label="Respond with">
              {interceptorResponseTypeOptions.map((option) => (
                <label
                  key={option.key}
                  className={cn(styles.segment, { [styles.isChecked]: rule.responseType === option.key })}
                >
                  <input
                    type="radio"
                    name={fieldId('responseType')}
                    value={option.key}
                    checked={rule.responseType === option.key}
                    onChange={handleResponseTypeChange}
                  />
                  {option.key === InterceptorResponseType.Result ? 'Result' : 'Error'}
                </label>
              ))}
            </div>
          </div>
          <label className={styles.field} htmlFor={fieldId('status')}>
            <span className={styles.fieldLabel}>HTTP status</span>
            <input
              id={fieldId('status')}
              className={cn(styles.textInput, styles.numberInput)}
              title="Clamped to 200-599"
              inputMode="numeric"
              value={String(rule.status)}
              onChange={handleStatusChange}
            />
          </label>
          <label className={styles.field} htmlFor={fieldId('delay')}>
            <span className={styles.fieldLabel}>Delay, ms</span>
            <input
              id={fieldId('delay')}
              className={cn(styles.textInput, styles.numberInput)}
              inputMode="numeric"
              value={String(rule.delay)}
              onChange={handleDelayChange}
            />
          </label>
        </div>

        <div className={styles.bodyHeader}>
          <span className={styles.fieldLabel}>{isError ? 'Error object' : 'Result value'}</span>
          {!isBodyValid && <span className={styles.invalid}>Not valid JSON - the rule stays inactive</span>}
          <span className={styles.bodyActions}>
            {isError && !hasErrorShape && (
              <button type="button" className={styles.linkButton} onClick={() => change({ body: errorTemplate })}>
                Use error template
              </button>
            )}
            <button
              type="button"
              className={styles.linkButton}
              disabled={!isBodyValid}
              onClick={() => change({ body: formatRuleBody(rule.body) })}
            >
              Format
            </button>
          </span>
        </div>
        <JsonTextarea
          name={fieldId('body')}
          className={styles.bodyEditor}
          value={rule.body}
          isInvalid={!isBodyValid}
          onChange={handleBodyChange}
        />
      </div>
    </section>
  );
};

export default RuleEditor;
