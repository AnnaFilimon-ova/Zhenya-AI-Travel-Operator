import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import type { Cart, Order, OrdersResponse } from "../types/api";

interface CartValue {
  cart: Cart | null;
  orders: Order[];
  failed: boolean;
  count: number;
  reload: () => Promise<void>;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [nextCart, nextOrders] = await Promise.all([
        api<Cart>("/api/cart"),
        api<OrdersResponse>("/api/orders"),
      ]);
      setCart(nextCart);
      setOrders(nextOrders.orders);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void reload();
    const onVisible = () => {
      if (!document.hidden) void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const count = cart?.items.length ?? 0;
  const value = useMemo(() => ({ cart, orders, failed, count, reload }), [cart, orders, failed, count, reload]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart должен вызываться внутри <CartProvider>");
  return ctx;
}
