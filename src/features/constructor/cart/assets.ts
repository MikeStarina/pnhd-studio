'use client';
import { useEffect, useState } from 'react';
import { createStore, delMany, get, keys, setMany } from 'idb-keyval';
import type { CartDesign } from './types';

/**
 * Картинки позиций «свой принт» в IndexedDB: превью, файлы печати и исходники весят мегабайты —
 * в localStorage (≈5 МБ на всё) они не помещаются. Ключ — `<id позиции>/<имя>`.
 */
let assets: ReturnType<typeof createStore> | undefined;
/** Одно хранилище на страницу, создаётся при первом обращении: на сервере модуль импортируется, а IndexedDB там нет. */
const store = () => (assets ??= createStore('pnhd-cart-designs', 'assets'));

/**
 * Храним байты и тип, а не Blob: WebKit (Safari в части режимов) не кладёт Blob в IndexedDB — запись падает.
 * ArrayBuffer принимают все браузеры.
 */
interface Stored { type: string; data: ArrayBuffer }

/** Свежая позиция могла записать картинки, но ещё не попасть в корзину (или в соседнюю вкладку): её не трогаем. */
const GRACE_MS = 10 * 60_000;

/** Кто ждёт картинку, которую ещё готовят (useAssetUrl). */
const onSaved = new Set<(keys: string[]) => void>();

export const newDesignId = () => `d-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export async function putAssets(designId: string, entries: Array<[name: string, blob: Blob]>): Promise<string[]> {
  const pairs = await Promise.all(entries.map(async ([name, blob]): Promise<[string, Stored]> =>
    [`${designId}/${name}`, { type: blob.type, data: await blob.arrayBuffer() }]));
  await setMany(pairs, store());
  const saved = pairs.map(([key]) => key);
  onSaved.forEach((fn) => fn(saved));
  return saved;
}

export async function getAsset(key: string): Promise<Blob | undefined> {
  const hit = await get<Stored>(key, store());
  return hit && new Blob([hit.data], { type: hit.type });
}

export async function deleteDesignAssets(designId: string): Promise<void> {
  const all = (await keys<string>(store())).filter((k) => k.startsWith(`${designId}/`));
  if (all.length) await delMany(all, store());
}

/** Удаляет картинки позиций, которых нет в корзине (удалены в другой вкладке, брошено добавление). */
export async function collectGarbage(keepIds: string[]): Promise<void> {
  const keep = new Set(keepIds);
  const now = Date.now();
  const stale = (await keys<string>(store())).filter((k) => {
    const id = k.split('/')[0];
    const born = Number(id.split('-')[1]);
    return !keep.has(id) && !(now - born < GRACE_MS);
  });
  if (stale.length) await delMany(stale, store());
}

/** Слои позиции для холста: свои картинки — временные адреса blob: вместо ключей IndexedDB. */
export async function localLayers(design: CartDesign): Promise<{ layers: CartDesign['layers']; release: () => void }> {
  const urls: string[] = [];
  const layers = await Promise.all(design.layers.map(async (l) => {
    if (l.kind !== 'image' || !l.src.startsWith(`${design.id}/`)) return l;
    const blob = await getAsset(l.src);
    if (!blob) return l;
    const src = URL.createObjectURL(blob);
    urls.push(src);
    return { ...l, src };
  }));
  return { layers, release: () => urls.forEach((url) => URL.revokeObjectURL(url)) };
}

/**
 * Адрес картинки из IndexedDB для <img>; null — пока читается или картинки нет. Картинку ещё готовят — появится сама.
 * files — состояние файлов позиции: готовая в другой вкладке картинка перечитывается, когда оно сменилось.
 */
export function useAssetUrl(key: string | undefined, files?: CartDesign['files']): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return setUrl(null);
    let made: string | null = null;
    let alive = true;
    const read = () => getAsset(key).then((blob) => {
      if (!alive) return;
      if (made) URL.revokeObjectURL(made);
      // Картинки по новому ключу нет: прежний адрес уже освобождён, показывать его нельзя.
      made = blob ? URL.createObjectURL(blob) : null;
      setUrl(made);
    }).catch(() => alive && setUrl(null));
    const saved = (keys: string[]) => { if (keys.includes(key)) void read(); };
    onSaved.add(saved);
    void read();
    return () => {
      alive = false;
      onSaved.delete(saved);
      if (made) URL.revokeObjectURL(made);
    };
  }, [key, files]);
  return url;
}

/** Адреса нескольких картинок сразу (просмотр позиции крупно). Пустой список — ничего не грузим. */
export function useAssetUrls(keys: string[]): Array<string | null> {
  const [urls, setUrls] = useState<Array<string | null>>([]);
  // JSON, а не склейка разделителем: в ключе — имя файла клиента, в нём может быть любой символ
  const joined = JSON.stringify(keys);
  useEffect(() => {
    const list: string[] = JSON.parse(joined);
    const made: string[] = [];
    let alive = true;
    setUrls(list.map(() => null));
    Promise.all(list.map((key) => getAsset(key).catch(() => undefined))).then((blobs) => {
      const next = blobs.map((blob) => {
        if (!blob) return null;
        const url = URL.createObjectURL(blob);
        made.push(url);
        return url;
      });
      if (alive) setUrls(next);
      else made.forEach((url) => URL.revokeObjectURL(url));
    });
    return () => {
      alive = false;
      made.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [joined]);
  return urls;
}
