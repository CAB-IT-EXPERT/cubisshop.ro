import type { ShopInvoiceAutomationSettings } from '../services/shopApi';

export type Flow = {
  id: 'card' | 'cod';
  title: string;
  short: string;
  issue: 'card_issue_enabled' | 'cod_issue_enabled';
  email: 'card_email_enabled' | 'cod_email_enabled';
  trigger: string;
  event: string;
  condition: string;
};
export type Rule = Flow['issue'] | Flow['email'];
export type Step = {
  icon: 'bag' | 'receipt' | 'edit' | 'mail' | 'mailOff';
  title: string;
  note: string;
  active: boolean;
};
export const flows: Flow[];
export const labels: Record<'issue' | 'email' | 'locked' | 'safety' | 'explanation', string>;
export function settings(input: ShopInvoiceAutomationSettings): Pick<ShopInvoiceAutomationSettings, Rule>;
export function preview(flow: Flow, input: ShopInvoiceAutomationSettings): Step[];
