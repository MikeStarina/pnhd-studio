'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStore } from 'react-redux';
import { AddedPrompt, ConstructorApp, type InitialState } from '@/features/constructor';
import { normalizeSizeKey } from '@/app/utils/product-sizes';
import { findBySlug } from '@/features/constructor/api/catalog';
import { getAsset } from '@/features/constructor/cart/assets';
import type { CartDesign } from '@/features/constructor/cart/types';
import { clearScopedDrafts, type DraftState } from '@/features/constructor/model/draft';
import type { Garment } from '@/features/constructor/model/types';
import { useAppDispatch, useAppSelector } from '@/redux/redux-hooks';
import type { RootState } from '@/redux/store';
import { actions as designActions } from '@/redux/cart-designs-slice/cart-designs.slice';
import { actions as cartActions } from '@/redux/cart-slice/cart.slice';
import { trackAdd, trackRemove } from '@/components/site/analytics';
import { useConstructor } from '@/features/constructor/model/store';

/**
 * Конструктор на сайте: готовое изделие с принтом уходит в корзину (adr/0001).
 * - `?edit=<id позиции>` — правка позиции «свой принт»: открывается её макет, «Сохранить» заменяет позицию;
 * - `?product=<slug>&replace=<itemCartId>` — принт на товар из корзины: та же вещь, те же размеры,
 *   а голая вещь из корзины уходит, когда изделие с принтом туда ляжет.
 */
export function ConstructorWithCart() {
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const router = useRouter();
  // Только что добавленные изделия (одно нажатие кладёт все модели с размерами): окно «Добавлено в корзину».
  // При правке позиции окна нет — сразу в корзину.
  const [added, setAdded] = useState<CartDesign[]>([]);
  // Параметры запоминаем при первом рендере: конструктор сам убирает ?product из адреса.
  // useSearchParams, а не window.location: при переходе по ссылке без перезагрузки адрес в окне ещё старый.
  const search = useSearchParams();
  const params = useRef<{ edit: string | null; replace: string | null; product: string | null }>();
  params.current ??= { edit: search.get('edit'), replace: search.get('replace'), product: search.get('product') };
  const { edit, replace, product } = params.current;
  // Позиции из ссылки ?edit= может уже не быть (удалена, «Назад» после сохранения) — тогда это обычное добавление.
  const cartCount = useAppSelector((s) => (s.cart.order?.length ?? 0) + s.cartDesigns.items.length);
  const designs = useAppSelector((s) => s.cartDesigns.items);
  const otherDesigns = useMemo(() => designs.filter((d) => d.id !== edit), [designs, edit]);
  const editFound = useAppSelector((s) => !!edit && (!s.cartDesigns.hydrated || s.cartDesigns.items.some((d) => d.id === edit)));

  // Черновики правок, чьих позиций в корзине уже нет (правку бросили, позицию удалили), иначе лежат в браузере вечно.
  const cartReady = useAppSelector((s) => s.cart.hydrated && s.cartDesigns.hydrated);
  useEffect(() => {
    if (!cartReady) return;
    const { cart, cartDesigns } = store.getState();
    clearScopedDrafts([...cartDesigns.items.map((d) => `edit:${d.id}`), ...(cart.order ?? []).map((e) => `replace:${e.itemCartId}`)]);
  }, [cartReady, store]);

  const initial = async (garments: Garment[]): Promise<InitialState> => {
    await cartRead(store);
    if (edit) {
      const design = store.getState().cartDesigns.items.find((d) => d.id === edit);
      if (design) return { base: JSON.stringify(design.quantities), start: () => fromDesign(design) };
      return { notice: 'Этого изделия уже нет в корзине — собери новое.' };
    }
    if (replace) {
      const elem = store.getState().cart.order?.find((e) => e.itemCartId === replace);
      if (!elem) return {};
      // Размеры — в виде конструктора (normalizeSizeKey): в каталоге бывает «m» или «2Xl», а конструктор знает «M», «XXL».
      const sizes = elem.item.sizes.filter((z) => (z.userQty ?? 0) > 0).reduce<Record<string, number>>((acc, z) => {
        const key = normalizeSizeKey(z.name);
        return { ...acc, [key]: (acc[key] ?? 0) + (z.userQty ?? 0) };
      }, {});
      // После перезагрузки ?product в адресе уже нет (конструктор его убирает): стартовать не с чего, но черновик сверить можно.
      const found = product ? findBySlug(garments, product) : null;
      return {
        base: JSON.stringify(sizes),
        start: found
          ? async () => ({
            garmentId: found.garment.id, variantId: found.variant.productId, side: 'front', method: useConstructor.getState().method,
            quantities: { [found.variant.productId]: sizes }, layers: [],
          })
          : undefined,
      };
    }
    return {};
  };

  const add = (design: CartDesign) => {
    const old = edit ? store.getState().cartDesigns.items.find((d) => d.id === edit) : undefined;
    const editing = !!old;
    // Для Метрики правка — это замена: старая позиция ушла, новая пришла, иначе каждая правка раздувает «добавления».
    for (const line of old?.price.lines ?? []) {
      trackRemove({ id: line.productId, name: `${old!.garment.name} — свой принт`, price: line.perItem, variant: line.color, quantity: line.qty });
    }
    if (old) dispatch(designActions.replace({ id: old.id, design }));
    else dispatch(designActions.add(design));
    if (replace && store.getState().cart.order?.some((e) => e.itemCartId === replace)) {
      dispatch(cartActions.deleteItemFromCart({ itemCartId: replace }));
    }
    for (const line of design.price.lines) {
      trackAdd({ id: line.productId, name: `${design.garment.name} — свой принт`, price: line.perItem, variant: line.color, quantity: line.qty });
    }
    if (editing) router.push('/cart');
    else setAdded((list) => [...list, design]);
  };

  return (
    <ConstructorApp
      onAddToCart={add}
      initial={edit || replace ? initial : undefined}
      draftScope={edit ? `edit:${edit}` : replace ? `replace:${replace}` : undefined}
      addLabel={editFound ? 'Сохранить в корзине' : undefined}
      cartCount={cartCount}
      cartDesigns={otherDesigns}
    >
      {added.length > 0 && (
        <AddedPrompt
          designs={added}
          onCart={() => router.push('/cart')}
          onMore={() => setAdded([])}
          onShop={() => router.push('/shop')}
        />
      )}
    </ConstructorApp>
  );
}

/** Корзина читается из хранилища браузера при загрузке страницы (cart-persist) — дожидаемся. */
function cartRead(store: ReturnType<typeof useStore<RootState>>): Promise<void> {
  const ready = () => store.getState().cart.hydrated && store.getState().cartDesigns.hydrated;
  if (ready()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = store.subscribe(() => {
      if (!ready()) return;
      stop();
      resolve();
    });
  });
}

/** Позиция корзины → состояние конструктора. Картинки — из IndexedDB, как временные адреса blob:. */
async function fromDesign(d: CartDesign): Promise<DraftState> {
  const layers = await Promise.all(d.layers.map(async (l) => {
    if (l.kind !== 'image' || !l.src.startsWith(`${d.id}/`)) return l;
    const blob = await getAsset(l.src);
    return blob ? { ...l, src: URL.createObjectURL(blob) } : l;
  }));
  return {
    garmentId: d.garment.id,
    variantId: d.price.lines[0]?.productId ?? Object.keys(d.quantities)[0] ?? null,
    side: d.sides[0] ?? 'front',
    method: d.method,
    quantities: d.quantities,
    layers,
  };
}
