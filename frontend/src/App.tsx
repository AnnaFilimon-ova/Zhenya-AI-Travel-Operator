import { BottomNav } from "./components/BottomNav";
import { Page } from "./components/Page";
import { Splash } from "./components/Splash";
import { CartProvider } from "./context/CartContext";
import { I18nProvider, useI18n } from "./context/I18nContext";
import { MascotProvider } from "./context/MascotContext";
import { NavProvider } from "./context/NavContext";
import { PersonaProvider } from "./context/PersonaContext";
import { ProfileProvider } from "./context/ProfileContext";
import { ThemeProvider } from "./context/ThemeContext";
import CartPage from "./pages/CartPage";
import HomePage from "./pages/HomePage";
import NearbyPage from "./pages/NearbyPage";
import ProfilePage from "./pages/ProfilePage";
import SettingsPage from "./pages/SettingsPage";
import { useEffect } from "react";

function Shell() {
  const { t } = useI18n();

  useEffect(() => {
    document.title = t("app.title");
  }, [t]);

  return (
    <>
      <Splash />
      <main>
        <Page name="home">
          <HomePage />
        </Page>
        <Page name="settings">
          <SettingsPage />
        </Page>
        <Page name="profile">
          <ProfilePage />
        </Page>
        <Page name="nearby">
          <NearbyPage />
        </Page>
        <Page name="cart">
          <CartPage />
        </Page>
      </main>
      <BottomNav />
    </>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <PersonaProvider>
          <MascotProvider>
            <ProfileProvider>
              <CartProvider>
                <NavProvider>
                  <Shell />
                </NavProvider>
              </CartProvider>
            </ProfileProvider>
          </MascotProvider>
        </PersonaProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
