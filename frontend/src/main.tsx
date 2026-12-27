import { Component, StrictMode, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { tg } from "./lib/telegram";

import "./styles/fonts.css";
import "./styles/theme.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/splash.css";
import "./styles/orbit.css";
import "./styles/mascot.css";
import "./styles/home.css";
import "./styles/hero.css";
import "./styles/progress.css";
import "./styles/search.css";
import "./styles/polish.css";

function telegramReady() {
  // Сигнализируем Telegram только после появления интерфейса.
  try { tg.ready?.(); } catch { /* старый клиент не должен блокировать React */ }
  try { tg.expand?.(); } catch { /* необязательная операция */ }
}

function dismissBoot() {
  document.getElementById("boot-status")?.remove();
  telegramReady();
}

function Ready() {
  useEffect(() => {
    dismissBoot();
  }, []);
  return null;
}

class StartupBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { dismissBoot(); }
  render() {
    if (this.state.failed) {
      return (
        <main role="alert" style={{ padding: "32px 12px", textAlign: "center" }}>
          <h2>Не удалось запустить Женю</h2>
          <p>Попробуйте открыть приложение заново.</p>
          <button type="button" onClick={() => location.reload()}>Повторить</button>
        </main>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Не найден корневой элемент #root");

createRoot(rootElement).render(
  <StrictMode>
    <StartupBoundary>
      <App />
      <Ready />
    </StartupBoundary>
  </StrictMode>,
);
