'use client';
import { useEffect, useRef, useState } from 'react';
import { DesignStage, type DesignStageHandle } from '../canvas/DesignStage';
import { localLayers, putAssets } from '../cart/assets';
import type { CartDesign } from '../cart/types';
import { ensureFont, layerFonts } from '../model/fonts';
import { createConstructorStore } from '../model/store';
import { sideMethod, type Garment } from '../model/types';
import { printVectorPdf } from '../pdf/printVectorPdf';

type ConstructorStore = ReturnType<typeof createConstructorStore>;

/** Кадр холста: превью в 2× выходит 1090×1254 на любом устройстве. */
const FRAME = { width: 545, height: 627 };
/** Сколько ждать мокап и картинки одной стороны (мс): на медленной сети они ещё грузятся. */
const READY_MS = 30_000;
/** Сколько ждать, пока позицию соберёт другая вкладка (мс). Дольше — она спит: собираем сами, второй сбор тех же файлов безвреден. */
const LOCK_MS = 45_000;

/** Память снимка освобождаем сразу: у Safari на телефоне общий предел на все canvas. */
function free(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

/** Снимок → PNG. Пустой снимок (браузер не смог создать canvas) — ошибка, а не пустая картинка в заказе. */
async function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/png'); });
  free(canvas);
  if (!blob?.size) throw new Error('export_empty');
  return blob;
}

/**
 * Собирает файлы позиции корзины: превью каждого цвета с каждой стороной и файл печати на сторону.
 * Рисует тот же холст, что в конструкторе, но невидимый и со своим состоянием: открытый макет клиента не трогает.
 */
export function DesignRenderer({ design, onDone, onFail }: {
  design: CartDesign;
  onDone: (prints: CartDesign['prints']) => void;
  onFail: () => void;
}) {
  const [store] = useState(createConstructorStore);
  const stage = useRef<DesignStageHandle>(null);

  useEffect(() => {
    // Позицию удалили из корзины или её файлы собрала другая вкладка — работа больше не нужна.
    const job = { alive: true };
    let started = false;
    const run = async () => {
      started = true;
      if (!job.alive) return;
      const { layers, release } = await localLayers(design);
      try {
        const prints = await renderFiles(design, layers, store, () => stage.current, job);
        if (job.alive) onDone(prints);
      } finally {
        release();
      }
    };
    // Корзина открыта в двух вкладках — собирает одна, вторая ждёт не дольше LOCK_MS.
    const waiting = new AbortController();
    const timer = setTimeout(() => waiting.abort(), LOCK_MS);
    const locked = navigator.locks
      ? navigator.locks.request(`design-files-${design.id}`, { signal: waiting.signal }, run).catch((e) => {
        if (started || !job.alive) throw e;
        return run();
      })
      : run();
    locked.catch((e) => {
      if (!job.alive) return;
      console.error('[constructor] design files failed', e);
      onFail();
    }).finally(() => clearTimeout(timer));
    return () => {
      job.alive = false;
      waiting.abort();
    };
    // Позиция — та, с которой начали: количество в корзине меняют, файлы от него не зависят.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div aria-hidden data-design-renderer="" style={{ ...FRAME, position: 'fixed', top: 0, left: -10_000, visibility: 'hidden', pointerEvents: 'none' }}>
      <DesignStage apiRef={stage} store={store} />
    </div>
  );
}

async function renderFiles(
  design: CartDesign, layers: CartDesign['layers'], store: ConstructorStore, handle: () => DesignStageHandle | null, job: { alive: boolean },
): Promise<CartDesign['prints']> {
  // Холст передаётся функцией: его методы помнят зону стороны, при которой созданы, — после смены стороны берём заново.
  const canvas = () => {
    const now = handle();
    if (!now) throw new Error('canvas_missing');
    return now;
  };
  await Promise.all(layerFonts(layers).map((font) => ensureFont(...font)));
  if (!job.alive) return [];

  const colors = design.previews.filter((p, i, all) => all.findIndex((q) => q.productId === p.productId) === i);
  const garment: Garment = {
    ...design.garment,
    basePrice: 0,
    variants: colors.map(({ productId, color, hex }) => ({
      productId, hex, colorName: color, slug: '', price: 0, sizes: [], stock: {}, description: '', composition: null, mockups: {}, photos: [],
    })),
  };
  canvas().setTurnEnabled(false);
  store.getState().setCatalog([garment]);
  store.getState().hydrate({
    garmentId: garment.id, variantId: colors[0].productId, side: design.sides[0], method: design.method, quantities: {}, layers,
  });

  const prints: CartDesign['prints'] = [];
  for (const preview of design.previews) {
    const { side } = preview;
    store.getState().selectVariant(preview.productId);
    store.getState().setSide(side);
    // Снимок — только когда холст показал этот цвет и сторону и загрузил их картинки.
    await canvas().whenReady(READY_MS);
    if (!job.alive) return [];
    const shot = canvas().exportPreview();
    if (!shot) throw new Error('export_failed');
    const png = await toPng(shot);
    // Позицию удалили, пока снимок сжимался, — её файл остался бы в хранилище без хозяина.
    if (!job.alive) return [];
    await putAssets(design.id, [[preview.asset.slice(design.id.length + 1), png]]);
    // Файл печати от цвета ткани не зависит — снимаем его один раз на сторону.
    if (prints.some((p) => p.side === side)) continue;

    const print = canvas().exportPrint();
    if (!print) throw new Error('export_failed');
    // DTF (рукава — всегда): дизайнеру нужен текст кривыми — под него кладут подложку. DTG печатают с PNG.
    // Это дополнение к PNG: не собрался — позиция всё равно готова.
    const vector = sideMethod(design.method, side) === 'dtf' && print.texts.length
      ? await printVectorPdf(print.art ? await toPng(print.art) : null, print.size, print.texts)
        .catch((e) => { console.error('[constructor] vector pdf', e); return null; })
      : null;
    // Снимок без надписей нужен только PDF; toPng свой снимок уже освободил.
    if (print.art) free(print.art);
    const files: Array<[string, Blob]> = [
      [`print_${side}_${print.dpi}dpi.png`, await toPng(print.image)],
      ...(vector ? [[`print_${side}_vector.pdf`, vector] as [string, Blob]] : []),
    ];
    if (!job.alive) return [];
    const [asset, vectorAsset] = await putAssets(design.id, files);
    prints.push({ side, dpi: print.dpi, asset, ...(vectorAsset ? { vector: vectorAsset } : {}) });
  }
  return prints;
}
