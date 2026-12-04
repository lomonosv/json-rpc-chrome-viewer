import { IInterceptorRule, IJsonRpcItem, InterceptorResponseType } from '~/logic/Interceptor/IInterceptorRule';
import { IRequest } from '~/logic/HTTPArchive/IRequest';

export const rulesStorageKey = 'interceptor_rules';
export const enabledStorageKey = 'interceptor_enabled';

const normaliseRule = (rule: Partial<IInterceptorRule>): IInterceptorRule => ({
  id: rule.id,
  isEnabled: rule.isEnabled ?? true,
  method: rule.method ?? '',
  url: rule.url ?? '',
  responseType: rule.responseType ?? InterceptorResponseType.Result,
  body: rule.body ?? '{}',
  status: rule.status ?? 200,
  delay: rule.delay ?? 0
});

export const createRule = (id: string): IInterceptorRule => normaliseRule({ id });

export const createRuleFromRequest = (id: string, item: IRequest): IInterceptorRule => {
  const hasResult = item.responseJSON?.result !== undefined;
  const responseType = hasResult ? InterceptorResponseType.Result : InterceptorResponseType.Error;
  const responseValue = hasResult ? item.responseJSON?.result : item.responseJSON?.error;

  return normaliseRule({
    id,
    method: item.requestJSON?.method ?? '',
    responseType,
    body: JSON.stringify(responseValue ?? {}, null, 2)
  });
};

export const normaliseRules = (stored: unknown): IInterceptorRule[] =>
  Array.isArray(stored) ? stored.filter((rule) => rule?.id).map(normaliseRule) : [];

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toMethodRegExp = (pattern: string): RegExp => new RegExp(`^${pattern.split('*').map(escapeRegExp).join('.*')}$`);

const matchesMethod = (pattern: string, method: string): boolean => {
  if (!pattern || typeof method !== 'string') {
    return false;
  }

  return pattern.includes('*') ? toMethodRegExp(pattern).test(method) : pattern === method;
};

export const isValidRuleBody = (body: string): boolean => {
  try {
    JSON.parse(body);

    return true;
  } catch (e) {
    return false;
  }
};

// Whether a rule's pattern covers a call, whatever its enabled state or body.
export const matchesRule = (rule: IInterceptorRule, method: string, url: string): boolean =>
  matchesMethod(rule.method, method) && (!rule.url || url.includes(rule.url));

export const findRule = (rules: IInterceptorRule[], method: string, url: string): IInterceptorRule =>
  rules.find((rule) => rule.isEnabled && isValidRuleBody(rule.body) && matchesRule(rule, method, url)) || null;

export enum RuleIssue {
  None = '',
  NeedsMethod = 'Needs a method',
  InvalidJson = 'Invalid JSON',
  Shadowed = 'Shadowed by a rule above'
}

/**
 * Why an enabled rule would not answer. Shadowing is only reported for the
 * certain case - an earlier live rule with the identical pattern - because
 * the first match wins (findRule) and two globs cannot be compared in general.
 */
export const getRuleIssue = (rules: IInterceptorRule[], index: number): RuleIssue => {
  const rule = rules[index];

  if (!rule.method) return RuleIssue.NeedsMethod;
  if (!isValidRuleBody(rule.body)) return RuleIssue.InvalidJson;

  const isShadowed = rules
    .slice(0, index)
    .some(
      (earlier) =>
        earlier.isEnabled && isValidRuleBody(earlier.body) && earlier.method === rule.method && earlier.url === rule.url
    );

  return isShadowed ? RuleIssue.Shadowed : RuleIssue.None;
};

export const formatRuleBody = (body: string): string => {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch (e) {
    return body;
  }
};

export const errorTemplate = JSON.stringify({ code: -32000, message: 'Server error' }, null, 2);

export const getRuleResponse = (rule: IInterceptorRule, id: string | number): IJsonRpcItem => ({
  jsonrpc: '2.0',
  id,
  [rule.responseType]: JSON.parse(rule.body)
});

export const getRuleStatus = (rule: IInterceptorRule): number => Math.min(599, Math.max(200, rule.status || 200));
