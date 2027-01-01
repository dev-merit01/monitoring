import { useLayoutEffect, useRef, type HTMLAttributes } from "react";

/** Use the browser top layer while keeping events and focus inside the owning control. */
export function FloatingMenu({
  preferredWidth,
  alignEnd,
  above,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  preferredWidth?: number;
  alignEnd?: boolean;
  above?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const menu = ref.current,
      anchor = menu?.parentElement;
    if (!menu || !anchor || !menu.showPopover) return;
    menu.showPopover();
    function place() {
      if (!menu || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(
        preferredWidth ?? rect.width,
        document.documentElement.clientWidth - 16,
      );
      const left = Math.max(
        8,
        Math.min(
          alignEnd ? rect.right - width : rect.left,
          document.documentElement.clientWidth - width - 8,
        ),
      );
      const below = innerHeight - rect.bottom - 8,
        top = rect.top - 8;
      const flip = above
        ? top >= below
        : below < Math.min(260, menu.scrollHeight + 2) && top > below;
      Object.assign(menu.style, {
        position: "fixed",
        inset: "auto",
        margin: "0",
        translate: "none",
        width: width + "px",
        left: left + "px",
        maxHeight: Math.max(0, Math.min(260, (flip ? top : below) - 4)) + "px",
      });
      menu.style.top =
        (flip ? rect.top - 4 - menu.offsetHeight : rect.bottom + 4) + "px";
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(anchor);
    observer.observe(menu);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      if (menu.matches(":popover-open")) menu.hidePopover();
    };
  }, [preferredWidth, alignEnd, above]);
  return (
    <div {...props} ref={ref} popover="manual">
      {children}
    </div>
  );
}
