# Женя — мини-апп (React + TypeScript + Vite)

```bash
npm ci
npm run dev      # http://localhost:5173, /api проксируется на VITE_API_PROXY_TARGET
npm run build    # TypeScript + Vite + совместимый с iOS классический JS-бандл
```

## Структура `src/`

| Папка | Что внутри |
| --- | --- |
| `context/` | Провайдеры состояния: `I18n`, `Theme`, `Persona`, `Mascot`, `Profile`, `Cart`, `Nav` |
| `pages/` | `HomePage`, `ProfilePage`, `SettingsPage`, `NearbyPage`, `CartPage` |
| `components/` | `Icon`, `Select`, `Segmented`, `Chip`, `ProfileProgress`, `Splash`, `BottomNav`, `Page` |
| `lib/` | `api` (fetch + `Authorization: tma ...`), `telegram` (типизированный WebApp), `storage`, утилиты |
| `locales/` | `ru.ts`, `en.ts`, `reactions.ts` (реплики талисмана) |
| `types/api.ts` | Типы ответов бэкенда |
| `styles/` | CSS интерфейса, подключается из `main.tsx` |
| `constants.ts` | Списки ключей (интересы, еда, города, персоны) |

Статика (шрифты, картинки) лежит в `public/static/`.

## Что важно знать

- Навигация — состояние `NavContext` (роутера нет). Страницы остаются смонтированными и прячутся через CSS, как и раньше: черновик профиля и результаты «Рядом» не теряются при переключении вкладок.
- Язык переключается сразу, без `location.reload()`.
- `t(key)` принимает любую строку: многие ключи собираются динамически (`travel.${key}`, `city.${name}`).
