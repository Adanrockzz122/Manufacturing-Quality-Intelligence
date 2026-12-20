import { useEffect, useRef, useState, type ReactNode } from "react";

/** Wide content scrolls inside this, and fades at the edge where there is more of it. */
export function ScrollBox({
  label,
  className = "",
  children,
}: {
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const look = () => {
      const left = element.scrollLeft > 1;
      const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setMore((old) => (old.left === left && old.right === right ? old : { left, right }));
    };
    look();
    element.addEventListener("scroll", look, { passive: true });
    const observer = new ResizeObserver(look);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => {
      element.removeEventListener("scroll", look);
      observer.disconnect();
    };
  }, []);
  const scrolls = more.left || more.right;
  return (
    <div
      ref={box}
      // Only a stop for the keyboard when there is something to scroll.
      tabIndex={scrolls ? 0 : undefined}
      role={label || scrolls ? "region" : undefined}
      aria-label={label ?? (scrolls ? "Table, scrolls sideways" : undefined)}
      className={`relative overflow-x-auto ${more.left ? "more-left" : ""} ${more.right ? "more-right" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
