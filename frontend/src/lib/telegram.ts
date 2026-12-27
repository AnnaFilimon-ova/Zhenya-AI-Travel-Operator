export type InvoiceStatus = "paid" | "cancelled" | "failed" | "pending";

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: { first_name?: string; language_code?: string } };
  colorScheme: "light" | "dark";
  ready: () => void;
  expand: () => void;
  close: () => void;
  setHeaderColor: (color: string) => void;
  setBackgroundColor: (color: string) => void;
  onEvent: (event: string, handler: () => void) => void;
  offEvent?: (event: string, handler: () => void) => void;
  openLink?: (url: string) => void;
  openInvoice?: (url: string, callback: (status: InvoiceStatus) => void) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const noop = () => {};

/** В обычном браузере (без Telegram) подставляем заглушку, чтобы приложение работало при разработке. */
const fallback: TelegramWebApp = {
  initData: "",
  initDataUnsafe: {},
  colorScheme: "light",
  ready: noop,
  expand: noop,
  close: noop,
  setHeaderColor: noop,
  setBackgroundColor: noop,
  onEvent: noop,
  offEvent: noop,
};

export const tg: TelegramWebApp = window.Telegram?.WebApp ?? fallback;

export const isInTelegram = Boolean(tg.initData);

export function openLink(url: string): void {
  if (typeof tg.openLink === "function") tg.openLink(url);
  else window.open(url, "_blank", "noopener");
}
