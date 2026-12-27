'use client';
import { useEffect, useMemo, useState } from 'react';
import { printKeys, type PrintKeys } from '../model/printRun';
import type { DesignLayer } from '../model/types';
import { visibleLayers } from '../model/visibility';
import { getAsset } from './assets';
import type { CartDesign } from './types';

/**
 * Отпечаток файла по содержимому (cyrb53 и размер). Не crypto.subtle: его нет на страницах без https
 * (проверка с телефона по локальной сети). Для денег отпечаток считает сервер сам — здесь хватает случайных совпадений.
 */
async function fileId(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (const x of bytes) {
    a = Math.imul(a ^ x, 2654435761);
    b = Math.imul(b ^ x, 1597334677);
  }
  return `${bytes.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

const isLocal = (src: string) => /^(data|blob):/.test(src);

/** Отпечатки картинок по адресу: одну картинку читаем один раз за страницу. */
const known = new Map<string, Promise<string | null>>();
const ready = new Map<string, string | null>();
function idOf(src: string, read: () => Promise<Blob | undefined>): Promise<string | null> {
  const found = known.get(src) ?? read().then((blob) => (blob ? fileId(blob) : null)).catch(() => null).then((id) => {
    // Не прочиталась — следующая попытка начнёт заново.
    if (id === null) known.delete(src);
    else ready.set(src, id);
    return id;
  });
  known.set(src, found);
  return found;
}

const imageSrcs = (layers: DesignLayer[]) => [...new Set(layers.flatMap((l) => (l.kind === 'image' ? [l.src] : [])))];

/** Картинка не прочиталась — null: неполные отпечатки в корзину не сохраняем, следующая загрузка страницы попробует снова. */
const allRead = (layers: DesignLayer[], ids: Map<string, string | null>): PrintKeys | null =>
  visibleLayers(layers).some((l) => l.kind === 'image' && !ids.get(l.src)) ? null : printKeys(layers, (l) => ids.get(l.src) ?? null);

/** Отпечатки принтов слоёв холста: свои файлы — по содержимому, готовые картинки сайта — по адресу. */
export async function layersPrintKeys(layers: DesignLayer[]): Promise<PrintKeys | null> {
  const ids = new Map(await Promise.all(imageSrcs(layers).map(async (src): Promise<[string, string | null]> =>
    [src, isLocal(src) ? await idOf(src, async () => (await fetch(src)).blob()) : src])));
  return allRead(layers, ids);
}

/** То же для позиции корзины: её картинки лежат в IndexedDB. */
export async function designPrintKeys(design: CartDesign): Promise<PrintKeys | null> {
  if (design.printKeys) return design.printKeys;
  const own = `${design.id}/`;
  const ids = new Map(await Promise.all(imageSrcs(design.layers).map(async (src): Promise<[string, string | null]> =>
    [src, src.startsWith(own) ? await idOf(src, () => getAsset(src)) : src])));
  return allRead(design.layers, ids);
}

/** Отпечатки принтов на холсте. Пока файл читается, картинка узнаётся по адресу: у моделей конструктора принт и так один. */
export function useLayersPrintKeys(layers: DesignLayer[]): PrintKeys {
  const [read, setRead] = useState(0);
  useEffect(() => {
    if (!imageSrcs(layers).some((src) => isLocal(src) && !ready.has(src))) return;
    let alive = true;
    void layersPrintKeys(layers).then(() => alive && setRead((n) => n + 1));
    return () => { alive = false; };
  }, [layers]);
  // read: файл прочитан — отпечаток картинки теперь по содержимому.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => printKeys(layers, (l) => ready.get(l.src) ?? l.src), [layers, read]);
}
