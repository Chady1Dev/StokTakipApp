import { useRef, type ReactNode, type WheelEvent, type MouseEvent } from 'react';

export interface HorizontalScrollStripProps {
  children: ReactNode;
  className?: string;
}

/**
 * Hem mobilde parmak kaydırmayı (touch-pan-x) hem de masaüstünde mouse tekerleği
 * ve sürükle-kaydır (drag-to-scroll) desteğini tek bileşende sunar.
 */
export function HorizontalScrollStrip({
  children,
  className = '',
}: HorizontalScrollStripProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) {
      return;
    }
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  };

  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) {
      return;
    }
    const el = containerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) {
      return;
    }
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    const el = containerRef.current;
    if (!state.active || !el) {
      return;
    }
    const dx = e.clientX - state.startX;
    if (Math.abs(dx) > 5) {
      state.moved = true;
    }
    if (state.moved) {
      el.scrollLeft = state.startScrollLeft - dx;
    }
  };

  const endDrag = () => {
    dragStateRef.current.active = false;
  };

  const handleClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      onClickCapture={handleClickCapture}
      className={`overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain cursor-grab active:cursor-grabbing select-none ${className}`}
    >
      {children}
    </div>
  );
}
