import React, { ChangeEventHandler, useMemo } from 'react';
import cn from 'classnames';
import Input from '~/components/common/Input';
import JsonTextarea from '~/components/common/JsonTextarea';
import JsonViewer from '~/components/common/JsonViewer';
import { ExpandTreeState } from '~/components/common/JsonViewer/ExpandTreeState';
import {
  IInterceptorRule,
  InterceptorResponseType,
  interceptorResponseTypeOptions
} from '~/logic/Interceptor/IInterceptorRule';
import { RuleIssue, errorTemplate, formatRuleBody, getRuleStatus, isValidRuleBody } from '~/logic/Interceptor/rules';
import { formatDuration } from '~/logic/HTTPArchive/summary';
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

// JSON-RPC errors usually ride a 200, so 200 leads for both response types.
const statusPresets = [200, 400, 429, 500, 503];
const delayPresets = [0, 300, 1000, 3000, 10000];

const toNumber = (value: string, fallback: number): number => {
  const parsed = parseInt(value, 10);

  return Number.isNaN(parsed) ? fallback : parsed;
};

const getState = (rule: IInterceptorRule, issue: RuleIssue, isMasterOn: boolean): { tone: string; text: string } => {
  if (!rule.isEnabled) return { tone: 'off', text: 'Rule is off' };
  if (issue) return { tone: 'warning', text: issue };
  if (!isMasterOn) return { tone: 'off', text: 'Ready - interception is off' };

  return { tone: 'live', text: 'Live - answering matching calls' };
};

const RuleEditor = ({ rule, issue, reach, isMasterOn, onChange, onDuplicate, onRemove, onTurnOn }: IComponentProps) => {
  const isBodyValid = isValidRuleBody(rule.body);
  const isError = rule.responseType === InterceptorResponseType.Error;
  const state = getState(rule, issue, isMasterOn);
  const fieldId = (field: string) => `rule-${field}`;
  const change = (patch: Partial<IInterceptorRule>) => onChange(rule.id, patch);

  // What the page receives: the envelope findRule's caller builds, with an id
  // the real call supplies at the time.
  const preview = useMemo(() => {
    if (!isBodyValid) return null;

    return { jsonrpc: '2.0', id: '‹request id›', [rule.responseType]: JSON.parse(rule.body) };
  }, [rule.body, rule.responseType, isBodyValid]);

  const handleMethodChange: ChangeEventHandler<HTMLInputElement> = (e) => change({ method: e.target.value });
  const handleUrlChange: ChangeEventHandler<HTMLInputElement> = (e) => change({ url: e.target.value });
  const handleStatusChange: ChangeEventHandler<HTMLInputElement> = (e) =>
    change({ status: toNumber(e.target.value, 200) });
  const handleDelayChange: ChangeEventHandler<HTMLInputElement> = (e) => change({ delay: toNumber(e.target.value, 0) });
  const handleBodyChange: ChangeEventHandler<HTMLTextAreaElement> = (e) => change({ body: e.target.value });
  const handleResponseTypeChange: ChangeEventHandler<HTMLInputElement> = (e) =>
    change({ responseType: e.target.value as InterceptorResponseType });
  const hasErrorShape = isBodyValid && /"code"\s*:/.test(rule.body);

  return (
    <section className={styles.editor} aria-label={`Rule ${rule.method || 'untitled'}`}>
      {!isMasterOn && (
        <div className={styles.offNotice}>
          <span>Interception is off - this rule is saved, but nothing is answered until you turn it on.</span>
          <button type="button" className={styles.secondaryButton} onClick={onTurnOn}>
            Turn on
          </button>
        </div>
      )}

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
        <span className={cn(styles.stateTag, styles[state.tone])}>
          <span className={styles.stateDot} aria-hidden="true" />
          {state.text}
        </span>
        <span className={styles.editorActions}>
          <button type="button" className={styles.ghostButton} onClick={() => onDuplicate(rule.id)}>
            Duplicate
          </button>
          <button type="button" className={cn(styles.ghostButton, styles.isDanger)} onClick={() => onRemove(rule.id)}>
            Delete
          </button>
        </span>
      </header>

      <div className={styles.editorScroll}>
        <div className={styles.blocks}>
          <section className={styles.block}>
            <h3 className={styles.blockTitle}>Match</h3>
            <p className={styles.blockHint}>
              Exact method, or <code>*</code> as a wildcard - <code>eth_*</code>, <code>user.*</code>.
            </p>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('url')}>
                URL contains
              </label>
              <Input
                wrapperClassName={styles.inputGrow}
                name={fieldId('url')}
                placeholder="any url"
                className={styles.textInput}
                value={rule.url}
                onChange={handleUrlChange}
              />
            </div>
            <p className={cn(styles.reach, { [styles.isEmpty]: !reach.matched })}>
              {reach.matched
                ? `Covers ${reach.matched} captured ${reach.matched === 1 ? 'call' : 'calls'} in this session`
                : 'No captured call matches yet'}
              {!!reach.mocked && <span className={styles.reachMocked}> · {reach.mocked} already mocked</span>}
            </p>
          </section>

          <section className={styles.block}>
            <h3 className={styles.blockTitle}>Response</h3>
            <div className={styles.segmented} role="radiogroup" aria-label="Respond with">
              {interceptorResponseTypeOptions.map((option) => (
                <label
                  key={option.key}
                  className={cn(styles.segment, {
                    [styles.isChecked]: rule.responseType === option.key,
                    [styles.isErrorSegment]: option.key === InterceptorResponseType.Error
                  })}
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
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('status')}>
                HTTP status
              </label>
              <div className={styles.presetRow}>
                <Input
                  name={fieldId('status')}
                  title="Clamped to 200-599"
                  className={styles.numberInput}
                  value={String(rule.status)}
                  onChange={handleStatusChange}
                />
                {statusPresets.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={cn(styles.preset, { [styles.isChecked]: rule.status === status })}
                    onClick={() => change({ status })}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('delay')}>
                Delay
              </label>
              <div className={styles.presetRow}>
                <span className={styles.inputWithSuffix}>
                  <Input
                    name={fieldId('delay')}
                    className={styles.numberInput}
                    value={String(rule.delay)}
                    onChange={handleDelayChange}
                  />
                  <span className={styles.fieldSuffix}>ms</span>
                </span>
                {delayPresets.map((delay) => (
                  <button
                    key={delay}
                    type="button"
                    className={cn(styles.preset, { [styles.isChecked]: rule.delay === delay })}
                    onClick={() => change({ delay })}
                  >
                    {delay ? formatDuration(delay) : 'none'}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        <div className={styles.bodyRow}>
          <section className={cn(styles.block, styles.bodyBlock)}>
            <div className={styles.blockHeader}>
              <h3 className={styles.blockTitle}>{isError ? 'Error object' : 'Result value'}</h3>
              <span className={cn(styles.validity, { [styles.isInvalid]: !isBodyValid })}>
                {isBodyValid ? 'Valid JSON' : 'Not valid JSON - the rule stays inactive'}
              </span>
              {isError && !hasErrorShape && (
                <button type="button" className={styles.ghostButton} onClick={() => change({ body: errorTemplate })}>
                  Use error template
                </button>
              )}
              <button
                type="button"
                className={styles.ghostButton}
                disabled={!isBodyValid}
                onClick={() => change({ body: formatRuleBody(rule.body) })}
              >
                Format
              </button>
            </div>
            <JsonTextarea
              name={fieldId('body')}
              className={styles.bodyEditor}
              value={rule.body}
              isInvalid={!isBodyValid}
              onChange={handleBodyChange}
            />
          </section>

          <section className={cn(styles.block, styles.previewBlock)}>
            <div className={styles.blockHeader}>
              <h3 className={styles.blockTitle}>The page receives</h3>
            </div>
            <div className={styles.previewMeta}>
              <span className={cn(styles.previewPill, { [styles.isErrorStatus]: getRuleStatus(rule) >= 400 })}>
                HTTP {getRuleStatus(rule)}
              </span>
              <span className={styles.previewPill}>
                {rule.delay ? `after ${formatDuration(rule.delay)}` : 'at once'}
              </span>
              <span className={styles.previewPill}>never hits the network</span>
            </div>
            <div className={styles.previewBody}>
              {preview ? (
                <JsonViewer src={preview} expandTreeState={ExpandTreeState.Expanded} />
              ) : (
                <p className={styles.previewEmpty}>Fix the JSON to see the response.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
};

export default RuleEditor;
