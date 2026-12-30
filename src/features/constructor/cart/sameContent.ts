'use client';
import { useEffect, useState } from 'react';
import { getAsset } from './assets';
import type { CartDesign } from './types';

/** Совпадают ли файлы байт в байт. */
export async function sameContent(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  const [left, right] = (await Promise.all([a.arrayBuffer(), b.arrayBuffer()])).map((data) => new Uint8Array(data));
  return left.every((byte, i) => byte === right[i]);
}

/** Какие из приложенных файлов уже есть в заказе исходником макета. */
export function useAlreadyInOrder(designs: CartDesign[], files: File[]): ReadonlySet<File> {
  const [found, setFound] = useState<ReadonlySet<File>>(new Set());
  // Строка, а не список: количество и цены изделий меняются, а исходники — нет, и перечитывать их незачем.
  const originals = JSON.stringify([...new Set(designs.flatMap((d) => d.originals.map((o) => o.asset)))]);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const same = new Set<File>();
      // По одному: все исходники разом в память телефона могут не поместиться.
      for (const asset of files.length ? (JSON.parse(originals) as string[]) : []) {
        const original = await getAsset(asset).catch(() => undefined);
        if (!alive) return;
        // Файл изменили на диске — не читается; об этом скажет отправка.
        for (const file of files) if (original && await sameContent(file, original).catch(() => false)) same.add(file);
      }
      if (alive) setFound(same);
    };
    void check();
    return () => { alive = false; };
  }, [originals, files]);
  return found;
}
