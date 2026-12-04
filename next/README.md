# Anna Astra — Next.js (кинематографичная 3D-сцена)

Полная версия сайта на **Next.js 16 (App Router)** со 3D-сценой «Погружение»:

- авторская диорама Анны (`GLB`, meshopt) — стол гадалки, её шар совмещён со сценой;
- PBR-текстуры Poly Haven (CC0): кирпич, дерево, бархат;
- объёмный raymarched свет (луч луны из окна + свеча);
- GPU-пыль в луче, fbm-туман, живое мерцание пламени;
- пост-стек: N8AO + Bloom + AgX + SMAA, виньетка и зерно;
- «темнота вместо качества»: сцена почти чёрная, свет оставлен точками
  (свеча, лунный луч, мистический фиолетовый), компенсируя средний полигонаж.

## Запуск

```bash
cd next
bun install        # или npm install
cp .env.example .env
bun run db:push    # SQLite-база для заявок формы
bun run dev        # http://localhost:3000
```

## Структура

- `src/lib/astra/world.ts` — сцена: свет, туман, пыль, диорама, скролл-хореография
- `src/lib/astra/engine.ts` — рендер-ядро (пост-стек, PMREM-среда, helpers)
- `src/components/astra/SceneCanvas.tsx` — фуллскрин-канвас
- `src/app/page.tsx` — страница (hero, услуги, запись, FAQ)
- `src/app/api/booking/route.ts` — API записи в SQLite
- `public/astra/models/astra-diorama.glb` — диорама Анны (исходник: Google Drive)
- `public/astra/textures/` — текстуры Poly Haven (CC0)

## Ассеты

- Модель: см. Google Drive (см. описание задачи); код корректно работает и без
  неё — показывается процедурный реквизит.
- Текстуры: Poly Haven, лицензия CC0.

Старая статическая версия сайта осталась в корне репозитория
(`index.html` + `css/` + `js/`) и продолжает работать на GitHub Pages.
