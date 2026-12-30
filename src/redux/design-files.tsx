'use client';
import { Component, useEffect, useState, type ReactNode } from 'react';
import type { Store } from '@reduxjs/toolkit';
import type { CartDesign } from '@/features/constructor/cart/types';
import { useAppDispatch, useAppSelector } from './redux-hooks';
import { actions } from './cart-designs-slice/cart-designs.slice';
import type { RootState } from './store';

type Renderer = typeof import('@/features/constructor/export/DesignRenderer').DesignRenderer;

/** Сколько ждать файл холста (мс): запрос может повиснуть без ошибки, и позиция осталась бы «готовится» навсегда. */
const CHUNK_MS = 60_000;
/** Сколько оформление ждёт очередное изделие (мс). Дольше — подготовка зависла: покупателю нужен ответ, а не вечная кнопка. */
const WAIT_MS = 120_000;

/** Холст живёт в корне сайта: его ошибка при отрисовке не должна ронять страницу. */
class RendererBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Готовит в фоне файлы изделий со своим принтом (превью и файлы печати), по одному изделию за раз.
 * Живёт в корне сайта: работа не прерывается переходом из конструктора в корзину, а после перезагрузки продолжается.
 */
const DesignFiles: React.FC = () => {
  const dispatch = useAppDispatch();
  const design = useAppSelector(({ cartDesigns }) => cartDesigns.items.find((d) => d.files === 'pending'));
  const id = design?.id;
  const [Renderer, setRenderer] = useState<Renderer | null>(null);

  // Холст тяжёлый: грузим его, только когда есть что готовить.
  useEffect(() => {
    if (!id || Renderer) return;
    let alive = true;
    const fail = () => alive && dispatch(actions.setFilesState({ id, files: 'failed' }));
    const timer = setTimeout(fail, CHUNK_MS);
    import(/* webpackChunkName: "design-renderer" */ '@/features/constructor/export/DesignRenderer')
      .then((m) => alive && setRenderer(() => m.DesignRenderer), fail)
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, Renderer, dispatch]);

  if (!design || !Renderer) return null;
  const fail = () => dispatch(actions.setFilesState({ id: design.id, files: 'failed' }));
  return (
    <RendererBoundary key={design.id} onFail={fail}>
      <Renderer design={design} onDone={(prints) => dispatch(actions.setPrints({ id: design.id, prints }))} onFail={fail} />
    </RendererBoundary>
  );
};

export default DesignFiles;

/**
 * Изделия с готовыми файлами: ждёт фоновую подготовку, сорвавшуюся запускает ещё раз. Снова не вышло или за WAIT_MS
 * не готово ни одно изделие — files_failed. `signal` — покупатель ушёл со страницы: ждать больше некому (files_left).
 */
export async function designsWithFiles(store: Store<RootState>, designs: CartDesign[], signal?: AbortSignal): Promise<CartDesign[]> {
  if (signal?.aborted) throw new Error('files_left');
  // Позицию удалили в другой вкладке, пока ждали: её файлы уже никто не соберёт.
  const current = () => designs.map((d): CartDesign =>
    store.getState().cartDesigns.items.find((x) => x.id === d.id) ?? (d.files ? { ...d, files: 'failed' } : d));
  for (const d of current()) if (d.files === 'failed') store.dispatch(actions.setFilesState({ id: d.id, files: 'pending' }));
  return new Promise((resolve, reject) => {
    const settle = (finish: () => void) => {
      clearTimeout(timer);
      stop();
      signal?.removeEventListener('abort', leave);
      finish();
    };
    const stall = () => settle(() => reject(new Error('files_failed')));
    const leave = () => settle(() => reject(new Error('files_left')));
    let left = Infinity;
    let timer = setTimeout(stall, WAIT_MS);
    const check = () => {
      const now = current();
      const pending = now.filter((d) => d.files === 'pending').length;
      if (!pending || now.some((d) => d.files === 'failed')) {
        settle(() => (now.some((d) => d.files) ? reject(new Error('files_failed')) : resolve(now)));
        return;
      }
      // Очередное изделие готово — отсчёт заново: изделий в корзине может быть много.
      if (pending < left) {
        clearTimeout(timer);
        timer = setTimeout(stall, WAIT_MS);
      }
      left = pending;
    };
    const stop = store.subscribe(check);
    signal?.addEventListener('abort', leave);
    check();
  });
}
