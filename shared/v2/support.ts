// Where to get help, shown when someone says they want to hurt or end their life (safety.ts
// distressSignal). Singapore services, checked against the Samaritans of Singapore's own services
// overview and the IMH listing on 8 Dec 2026. Re-check before every public demo: numbers change.

export interface SupportLine {
  name: string;
  detail: string;
  /** What to show, e.g. "1767". */
  number: string;
  /** tel: or https://wa.me link the app can open. */
  href: string;
}

export const SUPPORT_LINES: SupportLine[] = [
  { name: "Samaritans of Singapore (SOS)", detail: "24-hour hotline", number: "1767", href: "tel:1767" },
  { name: "SOS CareText", detail: "24-hour, on WhatsApp", number: "9151 1767", href: "https://wa.me/6591511767" },
  { name: "IMH Mental Health Helpline", detail: "24-hour", number: "6389 2222", href: "tel:63892222" },
];

/** Immediate danger. */
export const EMERGENCY_LINE: SupportLine = { name: "Emergency", detail: "ambulance, or go to the nearest A&E", number: "995", href: "tel:995" };
