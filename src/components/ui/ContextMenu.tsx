import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight } from './onyx-icons';

export interface ContextMenuItem {
  label: string;
  icon?: ReactNode;
  hint?: string;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  divider?: boolean;
  /** Небольшой заголовок группы над пунктом. */
  section?: string;
  /** Вложенное меню открывается внутри этой же панели (без перекрытий). */
  submenu?: ContextMenuItem[];
}

export interface OpenContextMenuOptions {
  items: ContextMenuItem[];
  /** Кнопка с тремя точками, от которой открывается меню. */
  anchor?: HTMLElement | DOMRect | null;
  /** Запасной вариант, если меню открывают программно. */
  x?: number;
  y?: number;
  heading?: string;
  subheading?: string;
}

interface ActiveMenu extends OpenContextMenuOptions {
  id: number;
}

interface ContextMenuContextValue {
  openMenu: (options: OpenContextMenuOptions) => void;
  closeMenu: () => void;
  isOpen: boolean;
}

const ContextMenuContext = createContext<ContextMenuContextValue | null>(null);

const VIEWPORT_MARGIN = 10;
const MENU_WIDTH = 264;
const ANCHOR_GAP = 8;

function rectFromAnchor(anchor: OpenContextMenuOptions['anchor']): DOMRect | null {
  if (!anchor) return null;
  if (typeof DOMRect !== 'undefined' && anchor instanceof DOMRect) return anchor;
  if (anchor instanceof HTMLElement) return anchor.getBoundingClientRect();
  return null;
}

function estimateHeight(items: ContextMenuItem[]): number {
  let height = 14;
  for (const item of items) {
    if (item.section) height += 26;
    height += 38;
    if (item.divider) height += 9;
  }
  return height;
}

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<ActiveMenu | null>(null);
  const seqRef = useRef(0);

  const openMenu = useCallback((options: OpenContextMenuOptions) => {
    // Одно глобальное меню: новое всегда заменяет предыдущее, поэтому
    // два меню никогда не окажутся открытыми одновременно.
    seqRef.current += 1;
    setMenu({ ...options, id: seqRef.current });
  }, []);

  const closeMenu = useCallback(() => setMenu(null), []);

  const value = useMemo<ContextMenuContextValue>(
    () => ({ openMenu, closeMenu, isOpen: menu !== null }),
    [openMenu, closeMenu, menu]
  );

  return (
    <ContextMenuContext.Provider value={value}>
      {children}
      {menu && <ContextMenuHost key={menu.id} menu={menu} onClose={closeMenu} />}
    </ContextMenuContext.Provider>
  );
}

export function useContextMenu(): ContextMenuContextValue {
  const ctx = useContext(ContextMenuContext);
  if (!ctx) {
    throw new Error('useContextMenu must be used inside ContextMenuProvider');
  }
  return ctx;
}

interface StackEntry {
  title: string;
  items: ContextMenuItem[];
}

interface ContextMenuHostProps {
  menu: ActiveMenu;
  onClose: () => void;
}

function ContextMenuHost({ menu, onClose }: ContextMenuHostProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [stack, setStack] = useState<StackEntry[]>([]);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false,
  });
  const [activeIndex, setActiveIndex] = useState(-1);

  const current = stack.length > 0 ? stack[stack.length - 1] : null;
  const items = current ? current.items : menu.items;

  // Все координаты считаем от реального размера панели: меню всегда
  // помещается во вьюпорт и привязано к своей кнопке с тремя точками.
  const positionMenu = useCallback(() => {
    const el = panelRef.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(MENU_WIDTH, vw - VIEWPORT_MARGIN * 2);
    const height = Math.min(el.offsetHeight, vh - VIEWPORT_MARGIN * 2);
    const rect = rectFromAnchor(menu.anchor);

    let left: number;
    let top: number;

    if (rect) {
      // Выравниваем по правому краю кнопки: так меню не уезжает за экран
      // у правой границы списка или нижней панели.
      left = rect.right - width;
      const below = rect.bottom + ANCHOR_GAP;
      const above = rect.top - height - ANCHOR_GAP;
      if (below + height <= vh - VIEWPORT_MARGIN) {
        top = below;
      } else if (above >= VIEWPORT_MARGIN) {
        top = above;
      } else {
        top = Math.max(VIEWPORT_MARGIN, vh - height - VIEWPORT_MARGIN);
      }
    } else {
      left = menu.x ?? 0;
      top = menu.y ?? 0;
    }

    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - width - VIEWPORT_MARGIN));
    top = Math.max(VIEWPORT_MARGIN, Math.min(top, vh - height - VIEWPORT_MARGIN));
    setCoords({ left, top, ready: true });
  }, [menu]);

  useLayoutEffect(() => {
    positionMenu();
  }, [positionMenu, items, stack.length]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [stack.length]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (stack.length > 0) {
          setStack((prev) => prev.slice(0, -1));
        } else {
          onClose();
        }
        return;
      }
      if (e.key === 'ArrowLeft' && stack.length > 0) {
        e.preventDefault();
        setStack((prev) => prev.slice(0, -1));
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const enabled = items
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => !item.disabled && !(item.divider && !item.label));
        if (enabled.length === 0) return;
        const currentPos = enabled.findIndex(({ index }) => index === activeIndex);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextPos = (currentPos + delta + enabled.length) % enabled.length;
        setActiveIndex(enabled[nextPos].index);
        return;
      }
      if (e.key === 'ArrowRight' && activeIndex >= 0) {
        const item = items[activeIndex];
        if (item?.submenu) {
          e.preventDefault();
          setStack((prev) => [...prev, { title: item.label, items: item.submenu! }]);
        }
        return;
      }
      if (e.key === 'Enter' && activeIndex >= 0) {
        const item = items[activeIndex];
        if (!item || item.disabled) return;
        e.preventDefault();
        activateItem(item);
      }
    };
    const onViewportChange = () => onClose();
    const onScroll = (e: Event) => {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) {
        return;
      }
      onClose();
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('blur', onViewportChange);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('blur', onViewportChange);
      window.removeEventListener('scroll', onScroll, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, items, onClose, stack.length]);

  const activateItem = (item: ContextMenuItem) => {
    if (item.disabled) return;
    if (item.submenu) {
      setStack((prev) => [...prev, { title: item.label, items: item.submenu! }]);
      return;
    }
    item.onClick?.();
    onClose();
  };

  const heading = current ? current.title : menu.heading;
  const subheading = current ? undefined : menu.subheading;

  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      aria-label={heading || 'Menu'}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        left: coords.left,
        top: coords.top,
        width: Math.min(MENU_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2),
        maxHeight: `calc(100vh - ${VIEWPORT_MARGIN * 2}px)`,
        visibility: coords.ready ? 'visible' : 'hidden',
      }}
      className="iskorka-context-menu"
    >
      {(stack.length > 0 || heading || subheading) && (
        <div className="iskorka-menu-head">
          {stack.length > 0 ? (
            <button
              type="button"
              className="iskorka-menu-back"
              onClick={() => setStack((prev) => prev.slice(0, -1))}
              aria-label="Back"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            {heading && <div className="iskorka-menu-heading">{heading}</div>}
            {subheading && <div className="iskorka-menu-subheading">{subheading}</div>}
          </div>
        </div>
      )}

      <div className="iskorka-menu-scroll">
        {items.map((item, index) => {
          const hasSubmenu = Boolean(item.submenu && item.submenu.length > 0);
          return (
            <div key={`${item.label}-${index}`}>
              {item.divider && <div className="iskorka-menu-divider" role="separator" />}
              {item.section && <div className="iskorka-menu-section">{item.section}</div>}
              <button
                type="button"
                role="menuitem"
                aria-disabled={item.disabled || undefined}
                aria-haspopup={hasSubmenu ? 'menu' : undefined}
                disabled={item.disabled}
                onMouseEnter={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onClick={() => activateItem(item)}
                className={`iskorka-menu-item ${item.danger ? 'is-danger' : ''} ${
                  activeIndex === index ? 'is-active' : ''
                } ${item.disabled ? 'is-disabled' : ''}`}
              >
                {item.icon && <span className="iskorka-menu-icon">{item.icon}</span>}
                <span className="iskorka-menu-label">{item.label}</span>
                {item.hint && <span className="iskorka-menu-hint">{item.hint}</span>}
                {item.checked && <Check className="iskorka-menu-check w-3.5 h-3.5" />}
                {hasSubmenu && <ChevronRight className="iskorka-menu-chevron w-3.5 h-3.5" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>,
    document.body
  );
}

/** Запасная оценка высоты для тестов и превью (не используется в рендере). */
export function estimateContextMenuHeight(items: ContextMenuItem[]): number {
  return Math.min(estimateHeight(items), window.innerHeight - VIEWPORT_MARGIN * 2);
}
