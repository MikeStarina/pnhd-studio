'use client';
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Store } from '@reduxjs/toolkit';
import type { CartDesign } from '@/features/constructor/cart/types';
import { useAppDispatch, useAppSelector } from './redux-hooks';
import { actions } from './cart-designs-slice/cart-designs.slice';
import type { RootState } from './store';

type Renderer = typeof import('@/features/constructor/export/DesignRenderer').DesignRenderer;

/** Сколько ждать файл холста (мс): запрос может повиснуть без ошибки, и позиция осталась бы «готовится» навсегда. */
const CHUNK_MS = 60_000;
/** Пауза после срыва (мс): к её концу Safari уже отказывает уходящей странице во всех загрузках. */
const RETRY_MS = 1_000;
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
 * Ждёт, пока странице снова можно загружать: на уходящей Safari отказывает даже адресу data:, которому не нужна сеть.
 * Других признаков ухода нет: pagehide приходит, только когда ответил сервер, а beforeunload на iPhone не приходит вовсе.
 */
async function loadingAllowed(): Promise<void> {
  await new Promise((resolve) => { setTimeout(resolve, RETRY_MS); });
  if (!(await fetch('data:,').then(() => true, () => false))) await loadingAllowed();
}

/**
 * Готовит файлы одного изделия. Срыв ещё не сбой: Safari обрывает загрузки, как только начался переход на другую
 * страницу. Уходим — позиция остаётся `pending`, следующая страница продолжит. Остались — ещё одна попытка,
 * и только после неё `failed`.
 */
const Preparation: React.FC<{ design: CartDesign }> = ({ design }) => {
  const dispatch = useAppDispatch();
  const { id } = design;
  const [failures, setFailures] = useState(0);
  const [Renderer, setRenderer] = useState<Renderer | null>(null);
  const fail = useCallback(() => {
    setRenderer(null);
    setFailures((n) => n + 1);
  }, []);

  // Холст тяжёлый: грузим его, только когда есть что готовить.
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveUp = () => { dispatch(actions.setFilesState({ id, files: 'failed' })); };
    const prepare = async () => {
      if (failures) await loadingAllowed();
      if (!alive) return;
      if (failures > 1) {
        giveUp();
        return;
      }
      timer = setTimeout(giveUp, CHUNK_MS);
      await import(/* webpackChunkName: "design-renderer" */ '@/features/constructor/export/DesignRenderer')
        .then((m) => alive && setRenderer(() => m.DesignRenderer), () => alive && fail());
      clearTimeout(timer);
    };
    void prepare();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [failures, fail, dispatch, id]);

  if (!Renderer) return null;
  return (
    <RendererBoundary onFail={fail}>
      <Renderer design={design} onDone={(prints) => dispatch(actions.setPrints({ id, prints }))} onFail={fail} />
    </RendererBoundary>
  );
};

/**
 * Готовит в фоне файлы изделий со своим принтом (превью и файлы печати), по одному изделию за раз.
 * Живёт в корне сайта: работа не прерывается переходом из конструктора в корзину, а после перезагрузки продолжается.
 */
const DesignFiles: React.FC = () => {
  const design = useAppSelector(({ cartDesigns }) => cartDesigns.items.find((d) => d.files === 'pending'));
  return design ? <Preparation key={design.id} design={design} /> : null;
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
