import { useCallback, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Chip } from "../components/Chip";
import { Icon } from "../components/Icon";
import { Select, type SelectOption } from "../components/Select";
import {
  NEARBY_CATEGORY_ICONS,
  NEARBY_CITIES,
  NEARBY_FALLBACK_CATEGORIES,
  NEARBY_RADII,
} from "../constants";
import { useI18n } from "../context/I18nContext";
import { api } from "../lib/api";
import { openLink } from "../lib/telegram";
import type { GeocodeResult, NearbyCategory, NearbyPlace, NearbyResponse } from "../types/api";

type Place = { kind: "city"; city: string } | { kind: "coords"; lat: number; lon: number } | null;
type Suggestions = { items: GeocodeResult[] } | { failed: true } | null;
type Result = { state: "hint" } | { state: "loading" } | { state: "error" } | { state: "ready"; data: NearbyResponse };

const SEARCH_DEBOUNCE_MS = 450;

const fallbackCategories: NearbyCategory[] = NEARBY_FALLBACK_CATEGORIES.map((key) => ({ key, suggested: false }));

function InfoCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="card cart-empty">
      <b>{title}</b>
      <small>{text}</small>
    </div>
  );
}

export default function NearbyPage() {
  const { t, has, lang } = useI18n();

  const [categories, setCategories] = useState<NearbyCategory[]>(fallbackCategories);
  const [category, setCategory] = useState("food");
  const [radius, setRadius] = useState<number>(1000);
  const [place, setPlace] = useState<Place>(null);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<Result>({ state: "hint" });

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestions>(null);

  const loadedOnce = useRef(false);
  const categoryTouched = useRef(false);
  const requestId = useRef(0);
  const searchId = useRef(0);
  const searchTimer = useRef(0);
  const searchBox = useRef<HTMLLabelElement>(null);

  const cityLabel = useCallback((city: string) => (has(`city.${city}`) ? t(`city.${city}`) : city), [has, t]);

  /* ---------- Категории с бэкенда ---------- */
  useEffect(() => {
    let active = true;
    api<{ categories: NearbyCategory[] }>("/api/nearby/categories")
      .then(({ categories: list }) => {
        if (!active || !Array.isArray(list) || list.length === 0) return;
        setCategories(list);
        const suggested = list.find((c) => c.suggested);
        if (suggested && !loadedOnce.current && !categoryTouched.current) setCategory(suggested.key);
      })
      .catch(() => {
        /* остаёмся на базовом наборе категорий */
      });
    return () => {
      active = false;
    };
  }, []);

  /* ---------- Загрузка мест при смене места / категории / радиуса ---------- */
  useEffect(() => {
    if (!place) return;
    const id = ++requestId.current;
    setResult({ state: "loading" });

    const params = new URLSearchParams({ category, radius: String(radius) });
    if (place.kind === "city") params.set("city", place.city);
    else {
      params.set("lat", String(place.lat));
      params.set("lon", String(place.lon));
    }

    api<NearbyResponse>(`/api/nearby?${params.toString()}`)
      .then((data) => {
        if (id !== requestId.current) return;
        loadedOnce.current = true;
        setResult({ state: "ready", data });
      })
      .catch(() => {
        if (id === requestId.current) setResult({ state: "error" });
      });
  }, [place, category, radius]);

  /* ---------- Поиск по названию ---------- */
  const hideSuggestions = useCallback(() => {
    searchId.current += 1;
    setSuggestions(null);
  }, []);

  const runSearch = useCallback(
    async (q: string) => {
      const id = ++searchId.current;
      try {
        const { results } = await api<{ results: GeocodeResult[] }>(
          `/api/geocode?q=${encodeURIComponent(q)}&lang=${lang}`,
        );
        if (id !== searchId.current) return;
        setSuggestions({ items: Array.isArray(results) ? results : [] });
      } catch {
        if (id === searchId.current) setSuggestions({ failed: true });
      }
    },
    [lang],
  );

  const onQueryChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setQuery(value);
    window.clearTimeout(searchTimer.current);
    const q = value.trim();
    if (q.length < 2) {
      hideSuggestions();
      return;
    }
    searchTimer.current = window.setTimeout(() => void runSearch(q), SEARCH_DEBOUNCE_MS);
  };

  const onQueryKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") hideSuggestions();
    if (event.key === "Enter") {
      event.preventDefault();
      window.clearTimeout(searchTimer.current);
      const q = query.trim();
      if (q.length >= 2) void runSearch(q);
    }
  };

  useEffect(() => {
    if (!suggestions) return;
    const onDocumentClick = (event: MouseEvent) => {
      if (!searchBox.current?.contains(event.target as Node) && !(event.target as Element).closest("#nearby-suggest")) {
        hideSuggestions();
      }
    };
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, [suggestions, hideSuggestions]);

  useEffect(() => () => window.clearTimeout(searchTimer.current), []);

  const pickSuggestion = (item: GeocodeResult) => {
    window.clearTimeout(searchTimer.current);
    hideSuggestions();
    setQuery(item.name);
    setStatus(t("nearby.searchingCity", { city: item.label }));
    setPlace({ kind: "coords", lat: item.lat, lon: item.lon });
  };

  const pickCity = (city: string) => {
    if (!city) return;
    window.clearTimeout(searchTimer.current);
    hideSuggestions();
    setQuery("");
    setStatus(t("nearby.searchingCity", { city: cityLabel(city) }));
    setPlace({ kind: "city", city });
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setStatus(t("nearby.noGeo"));
      return;
    }
    setStatus(t("nearby.locating"));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        window.clearTimeout(searchTimer.current);
        hideSuggestions();
        setQuery("");
        setStatus(t("nearby.showingNear"));
        setPlace({ kind: "coords", lat: coords.latitude, lon: coords.longitude });
      },
      () => setStatus(t("nearby.geoFailed")),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const cityOptions: SelectOption[] = [
    { value: "", label: t("nearby.noCity") },
    ...NEARBY_CITIES.map((city) => ({ value: city, label: cityLabel(city) })),
  ];

  const categoryLabel = (c: NearbyCategory) => (has(`cat.${c.key}`) ? t(`cat.${c.key}`) : c.label || c.key);

  return (
    <>
      <h2>{t("nearby.title")}</h2>
      <p className="hint" style={{ margin: "-6px 0 14px" }}>
        {t("nearby.about")}
      </p>

      <div className="card">
        <button className="save" id="nearby-locate" type="button" onClick={locate}>
          {t("nearby.locate")}
        </button>

        <label className="field" style={{ marginTop: 14 }} ref={searchBox}>
          <span>{t("nearby.search")}</span>
          <input
            id="nearby-q"
            type="text"
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            maxLength={80}
            placeholder={t("nearby.searchPlaceholder")}
            value={query}
            onChange={onQueryChange}
            onKeyDown={onQueryKeyDown}
          />
        </label>
        {suggestions && (
          <div className="suggest" id="nearby-suggest">
            {"failed" in suggestions ? (
              <small className="suggest-empty">{t("nearby.searchFailed")}</small>
            ) : suggestions.items.length === 0 ? (
              <small className="suggest-empty">{t("nearby.noResults")}</small>
            ) : (
              suggestions.items.map((item) => (
                <button
                  key={`${item.lat},${item.lon},${item.name}`}
                  type="button"
                  className="suggest-item"
                  onClick={() => pickSuggestion(item)}
                >
                  <Icon name="nearby" size={18} />
                  <span className="suggest-text">
                    <b>{item.name}</b>
                    <small>{item.label}</small>
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        <label className="field" style={{ marginTop: 14 }}>
          <span>{t("nearby.orCity")}</span>
          <Select
            id="nearby-city"
            value={place?.kind === "city" ? place.city : ""}
            options={cityOptions}
            onChange={pickCity}
          />
        </label>
        <small className="cart-note" id="nearby-status">
          {status}
        </small>
      </div>

      <div className="chips" id="nearby-cats" style={{ marginBottom: 10 }}>
        {categories.map((c) => (
          <Chip
            key={c.key}
            label={categoryLabel(c)}
            icon={NEARBY_CATEGORY_ICONS[c.key]}
            suggested={c.suggested}
            on={category === c.key}
            onClick={() => {
              categoryTouched.current = true;
              setCategory(c.key);
            }}
          />
        ))}
      </div>
      <div className="chips" id="nearby-radius" style={{ marginBottom: 14 }}>
        {NEARBY_RADII.map((meters) => (
          <Chip
            key={meters}
            label={meters < 1000 ? `${meters} ${t("unit.m")}` : `${meters / 1000} ${t("unit.km")}`}
            on={radius === meters}
            onClick={() => setRadius(meters)}
          />
        ))}
      </div>

      <div id="nearby-root">
        <Results result={result} />
      </div>
    </>
  );
}

function Results({ result }: { result: Result }) {
  const { t } = useI18n();

  switch (result.state) {
    case "hint":
      return <InfoCard title={t("nearby.hintTitle")} text={t("nearby.hintText")} />;
    case "loading":
      return <InfoCard title={t("nearby.loadingTitle")} text={t("nearby.loadingText")} />;
    case "error":
      return <InfoCard title={t("nearby.errorTitle")} text={t("nearby.errorText")} />;
    case "ready": {
      const { items, total, offline } = result.data;
      return (
        <>
          {items.length === 0 && <InfoCard title={t("nearby.emptyTitle")} text={t("nearby.emptyText")} />}
          {items.map((place) => (
            <PlaceCard key={`${place.lat},${place.lon},${place.name}`} place={place} />
          ))}
          {total > items.length && (
            <small className="cart-note">{t("nearby.shown", { shown: items.length, total })}</small>
          )}
          <small className="cart-note">
            {t("nearby.note")}
            {offline ? ` ${t("nearby.offlineNote")}` : ""}
          </small>
        </>
      );
    }
  }
}

function PlaceCard({ place }: { place: NearbyPlace }) {
  const { t, has, lang } = useI18n();

  const distance =
    place.distance_m < 1000
      ? `${place.distance_m} ${t("unit.m")}`
      : `${(place.distance_m / 1000).toFixed(1).replace(".", lang === "ru" ? "," : ".")} ${t("unit.km")}`;

  const kind = place.kind_key && has(`kind.${place.kind_key}`) ? t(`kind.${place.kind_key}`) : place.kind;
  const cuisine = Array.isArray(place.cuisine_keys)
    ? place.cuisine_keys
        .filter((key) => has(`cuisine.${key}`))
        .map((key) => t(`cuisine.${key}`))
        .join(", ")
    : place.cuisine;
  const meta = [kind, cuisine, place.address].filter(Boolean).join(" · ");
  const badges = place.badges ?? [];

  return (
    <div className="card place">
      <div className="cart-head">
        <div className="cart-title">
          <b>{place.name}</b>
          <small>{meta}</small>
        </div>
        <b className="place-dist">{distance}</b>
      </div>

      {badges.length > 0 && (
        <div className="place-badges">
          {badges.map((badge, i) => (
            <span key={badge.key ?? badge.text ?? i} className={badge.match ? "tag match" : "tag"}>
              {badge.key && has(`badge.${badge.key}`) ? t(`badge.${badge.key}`) : badge.text}
            </span>
          ))}
        </div>
      )}

      {place.opening_hours && <small className="cart-note">{t("nearby.hours", { hours: place.opening_hours })}</small>}

      <div className="place-links">
        <button
          type="button"
          className="idea-btn"
          onClick={() => openLink(`https://yandex.ru/maps/?pt=${place.lon},${place.lat}&z=17&l=map`)}
        >
          {t("nearby.onMap")}
        </button>
        {place.website && /^https?:\/\//.test(place.website) && (
          <button type="button" className="idea-btn" onClick={() => openLink(place.website as string)}>
            {t("nearby.site")}
          </button>
        )}
      </div>
    </div>
  );
}
