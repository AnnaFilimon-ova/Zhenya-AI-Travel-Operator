import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { useCart } from "../context/CartContext";
import { useI18n } from "../context/I18nContext";
import { useNav } from "../context/NavContext";
import { api, jsonBody } from "../lib/api";
import { openLink, tg, type InvoiceStatus } from "../lib/telegram";
import type {
  CartItem,
  CheckoutResponse,
  HotelCartItem,
  Order,
  OrdersResponse,
  TicketCartItem,
} from "../types/api";

const MIN_NIGHTS = 1;
const MAX_NIGHTS = 30;
const ORDER_POLL_ATTEMPTS = 10;
const ORDER_POLL_DELAY_MS = 1000;

const isTicket = (item: CartItem): item is TicketCartItem => item.type === "ticket";
const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

type InvoiceResult = InvoiceStatus | "unsupported";

function openInvoice(url: string): Promise<InvoiceResult> {
  return new Promise((resolve) => {
    if (typeof tg.openInvoice !== "function") {
      resolve("unsupported");
      return;
    }
    tg.openInvoice(url, resolve);
  });
}

/** После оплаты вебхук создаёт заказ не мгновенно — опрашиваем список, пока не появится новый код. */
async function waitForOrder(knownCode: string | null): Promise<Order | null> {
  for (let i = 0; i < ORDER_POLL_ATTEMPTS; i++) {
    const top = (await api<OrdersResponse>("/api/orders")).orders[0];
    if (top && top.code !== knownCode) return top;
    await sleep(ORDER_POLL_DELAY_MS);
  }
  return null;
}

export default function CartPage() {
  const { t } = useI18n();
  const { page } = useNav();
  const { cart, orders, failed, reload } = useCart();

  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [payMessage, setPayMessage] = useState("");
  const [paying, setPaying] = useState(false);
  const busy = useRef(false);

  // Как и раньше: при открытии вкладки подтягиваем актуальную корзину.
  useEffect(() => {
    if (page === "cart") void reload();
  }, [page, reload]);

  /** Выполняет запрос, не допуская параллельных действий, и обновляет корзину. */
  const act = async (request: () => Promise<unknown>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await request();
    } catch {
      /* ошибку покажет перезагрузка корзины, если она тоже упадёт */
    } finally {
      busy.current = false;
    }
    await reload();
  };

  const startPayment = async () => {
    if (busy.current) return;
    busy.current = true;
    setPaying(true);
    setPayMessage("");
    let message = "";
    try {
      const known = (await api<OrdersResponse>("/api/orders")).orders[0]?.code ?? null;
      const res = await api<CheckoutResponse>("/api/cart/checkout", { method: "POST" });
      if (res.mode === "demo") {
        setLastOrder(res.order);
      } else {
        const status = await openInvoice(res.url);
        if (status === "paid") {
          const order = await waitForOrder(known);
          if (order) setLastOrder(order);
          else message = t("cart.paidPending");
        } else if (status === "failed") {
          message = t("cart.payFailed");
        } else if (status === "unsupported") {
          message = t("cart.invoiceOnlyTelegram");
        }
      }
    } catch {
      message = t("cart.payStartFailed");
    } finally {
      busy.current = false;
      setPaying(false);
      setPayMessage(message);
    }
    await reload();
  };

  if (failed) {
    return (
      <>
        <CartHeader />
        <div className="card">{t("cart.loadFailed")}</div>
      </>
    );
  }

  const items = cart?.items ?? [];

  return (
    <>
      <CartHeader />
      {lastOrder && <SuccessCard order={lastOrder} onClose={() => setLastOrder(null)} />}

      {cart && items.length === 0 && !lastOrder && (
        <div className="card cart-empty">
          <b>{t("cart.emptyTitle")}</b>
          <small>{t("cart.emptyText")}</small>
          <button type="button" className="idea-btn" onClick={() => tg.close()}>
            {t("cart.backToChat")}
          </button>
        </div>
      )}

      {items.map((item) =>
        isTicket(item) ? (
          <TicketCard
            key={`ticket-${item.ticket_id}`}
            item={item}
            onRemove={() => void act(() => api(`/api/cart/ticket/${item.ticket_id}`, { method: "DELETE" }))}
          />
        ) : (
          <HotelCard
            key={`hotel-${item.id}`}
            item={item}
            onRemove={() => void act(() => api(`/api/cart/${item.id}`, { method: "DELETE" }))}
            onNights={(nights) =>
              void act(() => api(`/api/cart/${item.id}`, { method: "PATCH", body: jsonBody({ nights }) }))
            }
          />
        ),
      )}

      {cart && items.length > 0 && (
        <div className="card cart-summary">
          <div className="total-row">
            <span>{t("cart.total")}</span>
            <b>
              <Money value={cart.total} prefix="≈ " />
            </b>
          </div>
          <button className="save" type="button" disabled={paying} onClick={() => void startPayment()}>
            {t("cart.pay")}
          </button>
          {payMessage && <small className="cart-note">{payMessage}</small>}
        </div>
      )}

      {orders.length > 0 && <OrdersList orders={orders} />}
    </>
  );
}

function CartHeader() {
  const { t } = useI18n();
  return (
    <>
      <h2>{t("cart.title")}</h2>
      <p className="hint" style={{ margin: "-6px 0 14px" }}>
        {t("cart.hint")}
      </p>
    </>
  );
}

/** Форматирование суммы в рублях по текущей локали. */
function useMoney(value: number): string {
  const { locale } = useI18n();
  return `${Number(value).toLocaleString(locale)} ₽`;
}

function Money({ value, prefix = "" }: { value: number; prefix?: string }) {
  const text = useMoney(value);
  return <>{prefix + text}</>;
}

function HotelCard({
  item,
  onRemove,
  onNights,
}: {
  item: HotelCartItem;
  onRemove: () => void;
  onNights: (nights: number) => void;
}) {
  const { t, has, plural } = useI18n();

  const kind = item.kind && has(`hotelkind.${item.kind}`) ? t(`hotelkind.${item.kind}`) : item.kind_label;
  const city = has(`city.${item.city}`) ? t(`city.${item.city}`) : item.city;
  const meta = [kind, city, item.address || t("cart.noAddress")].filter(Boolean).join(" · ");

  return (
    <div className="card cart-item">
      <div className="cart-head">
        <div className="cart-title">
          <b>{item.name}</b>
          <small>{meta}</small>
        </div>
        <button type="button" className="icon-btn" aria-label={t("cart.delete")} onClick={onRemove}>
          <Icon name="trash" size={18} />
        </button>
      </div>

      <div className="cart-row">
        <div className="stepper">
          <button
            type="button"
            className="icon-btn"
            disabled={item.nights <= MIN_NIGHTS}
            aria-label={t("cart.fewerNights")}
            onClick={() => onNights(item.nights - 1)}
          >
            <Icon name="minus" size={16} />
          </button>
          <span className="stepper-value">
            {item.nights} {plural(item.nights, "nights")}
          </span>
          <button
            type="button"
            className="icon-btn"
            disabled={item.nights >= MAX_NIGHTS}
            aria-label={t("cart.moreNights")}
            onClick={() => onNights(item.nights + 1)}
          >
            <Icon name="plus" size={16} />
          </button>
        </div>
        <div className="cart-price">
          <b>
            <Money value={item.subtotal} prefix="≈ " />
          </b>
          <small>
            <Money value={item.price_per_night_est} prefix="≈ " /> {t("cart.perNight")}
          </small>
        </div>
      </div>
    </div>
  );
}

function TicketCard({ item, onRemove }: { item: TicketCartItem; onRemove: () => void }) {
  const { t, has, locale } = useI18n();

  const city = (value: string) => (has(`city.${value}`) ? t(`city.${value}`) : value);

  const dateText = (value?: string) => {
    if (!value || value.length < 10) return "";
    const [y, m, d] = value.slice(0, 10).split("-").map(Number);
    const date = new Date(y, m - 1, d).toLocaleDateString(locale, { day: "numeric", month: "long" });
    const time = value.length >= 16 && value[10] === "T" ? ` ${value.slice(11, 16)}` : "";
    return date + time;
  };

  const duration =
    typeof item.duration_min === "number"
      ? t("ticket.duration", {
          h: Math.floor(item.duration_min / 60),
          m: String(item.duration_min % 60).padStart(2, "0"),
        })
      : "";
  const transfers =
    typeof item.transfers === "number"
      ? item.transfers === 0
        ? t("ticket.direct")
        : t("ticket.transfers", { n: item.transfers })
      : "";

  return (
    <div className="card cart-item">
      <div className="cart-head">
        <div className="cart-title">
          <b className="with-ico">
            <Icon name="plane" size={18} />
            {`${city(item.origin)} → ${city(item.destination)}`}
          </b>
          <small>{[t("ticket.plane"), dateText(item.depart_at)].filter(Boolean).join(" · ")}</small>
        </div>
        <button type="button" className="icon-btn" aria-label={t("ticket.remove")} onClick={onRemove}>
          <Icon name="trash" size={18} />
        </button>
      </div>

      <div className="cart-row">
        <div>
          <small>{[duration, transfers].filter(Boolean).join(" · ")}</small>
        </div>
        <div className="cart-price">
          <b>
            <Money value={item.subtotal} prefix="≈ " />
          </b>
        </div>
      </div>

      {/^https:\/\//.test(item.url ?? "") && (
        <button type="button" className="idea-btn with-ico" onClick={() => openLink(item.url as string)}>
          <Icon name="link" size={16} />
          {t("ticket.buy")}
        </button>
      )}
    </div>
  );
}

function SuccessCard({ order, onClose }: { order: Order; onClose: () => void }) {
  const { t } = useI18n();
  const total = useMoney(order.total);
  const how = order.provider === "telegram_yookassa" ? t("cart.howYookassa") : t("cart.howDemo");

  return (
    <div className="card cart-success">
      <div className="with-ico success-title">
        <Icon name="done" size={22} />
        <b>{t("cart.orderDone")}</b>
      </div>
      <div className="order-code">{order.code}</div>
      <small>{t("cart.orderInfo", { total, how })}</small>
      <button type="button" className="idea-btn" onClick={onClose}>
        {t("cart.ok")}
      </button>
    </div>
  );
}

function OrdersList({ orders }: { orders: Order[] }) {
  const { t, locale } = useI18n();

  return (
    <div className="orders">
      <h3>{t("cart.myOrders")}</h3>
      {orders.map((order) => (
        <div className="card order-row" key={order.code}>
          <div>
            <b>{order.code}</b>
            <small>
              {new Date(order.created_at).toLocaleDateString(locale)} · {order.items.map((i) => i.name).join(", ")}
            </small>
          </div>
          <b>
            <Money value={order.total} prefix="≈ " />
          </b>
        </div>
      ))}
    </div>
  );
}
