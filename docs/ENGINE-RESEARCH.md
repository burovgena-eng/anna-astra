# Anna Astra — GitHub 3D-движки и инструменты (исследование)

Дата: 2026-12-04. Контекст: кинематографичная сцена на raw three.js r186 + postprocessing
(N8AO + bloom + AgX + SMAA) + свой объёмный свет + GPU-пыль + туман + GLB-диорама.

## Сравнительная таблица

| Repo | npm | Лицензия | Stars | Вердикт |
|---|---|---|---|---|
| pmndrs/react-three-fiber | @react-three/fiber 9.8.2 | MIT | ~34.1k | Позже |
| pmndrs/drei | @react-three/drei 10.7.9 | MIT | ~10.2k | Частично сейчас |
| pmndrs/react-postprocessing | @react-three/postprocessing 3.2.2 | MIT | ~1.9k | Позже |
| pmndrs/postprocessing | postprocessing 6.39.6 | Zlib | ~3.0k | Уже используется |
| theatre-js/theatre | @theatre/core+r3f 0.7.2 | Apache-2.0 | ~13.2k | Позже |
| pmndrs/leva | leva 0.10.1 | MIT | ~6.3k | Dev-only |
| gkjohnson/three-mesh-bvh | three-mesh-bvh 0.10.0 | MIT | ~3.6k | Позже |
| N8python/n8ao | n8ao 2.1.0 | ISC | ~0.5k | Уже используется |
| 0beqz/realism-effects | realism-effects 1.1.2 | MIT | ~1.8k | Пропустить |
| BabylonJS/Babylon.js | @babylonjs/core 9.38.1 | Apache-2.0 | ~26.6k | Пропустить |
| blendi-remade/dioramas | (не пакет) | MIT (код) | ~0.98k | Референс (уже портирован) |
| gltf-transform | @gltf-transform/core 4.5.1 | MIT | n/a | Опционально |

Совместимость: R3F 9.x = react >=19 <19.4, three >=0.156 (наш r186 ✓);
drei 10.x = react ^19, fiber ^9 ✓; @theatre/r3f всё ещё peer fiber ^8 (не обновлялся с 2024-05).

## Выводы

**Брать сейчас (низкий риск, инкрементально):**
- `@gltf-transform` CLI (prune + meshopt + KTX2) — сжать диораму GLB (сейчас 11.6 МБ),
  без изменений кода рендера.
- `leva` (только dev) — панель тюнинга объёмного света/пыли/пост-эффектов.
- `postprocessing.GodRaysEffect` — слой поверх нашего raymarched-объёмника для луча из окна.

**Позже:**
- R3F v9 + drei (Sparkles / Clouds / Environment / SoftShadows) — мигрировать сцену за сценой,
  не big-bang.
- Theatre.js — ждёт поддержки fiber 9; текущая scroll-хореография работает.

**Пропустить:**
- Babylon.js — полная замена ради нулевого выигрыша.
- realism-effects (SSGI) — заброшен (2023), тяжёлый.

## Топ-3 рекомендации
1. GLB-пайплайн: gltf-transform (prune + meshopt + KTX2) для быстрой загрузки.
2. Тонкая обёртка R3F v9 + drei — по мере надобности (Sparkles/Clouds вместо самописных слоёв).
3. Leva-тюнинг + GodRaysEffect в пост-стеке; Theatre.js отложить.
