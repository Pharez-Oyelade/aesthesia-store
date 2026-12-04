import { useEffect } from "react";

let activeLockCount = 0;
let savedScrollY = 0;
let savedStyles = null;

/**
 * Locks background page scrolling while `locked` is true.
 * Uses reference counting so overlapping overlays restore scroll cleanly.
 */
export const acquireScrollLock = () => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  if (activeLockCount === 0) {
    const { body, documentElement } = document;
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    const scrollbarWidth = window.innerWidth - documentElement.clientWidth;

    savedStyles = {
      htmlOverflow: documentElement.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      bodyPaddingRight: body.style.paddingRight,
    };

    documentElement.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${savedScrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";

    if (scrollbarWidth > 0) {
      const currentPaddingRight = Number.parseFloat(
        window.getComputedStyle(body).paddingRight || "0",
      );
      body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
    }
  }

  activeLockCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;

    activeLockCount = Math.max(0, activeLockCount - 1);
    if (activeLockCount === 0 && savedStyles) {
      const { body, documentElement } = document;
      documentElement.style.overflow = savedStyles.htmlOverflow;
      body.style.overflow = savedStyles.bodyOverflow;
      body.style.position = savedStyles.bodyPosition;
      body.style.top = savedStyles.bodyTop;
      body.style.left = savedStyles.bodyLeft;
      body.style.right = savedStyles.bodyRight;
      body.style.width = savedStyles.bodyWidth;
      body.style.paddingRight = savedStyles.bodyPaddingRight;

      const restoreY = savedScrollY;
      savedStyles = null;
      savedScrollY = 0;
      window.scrollTo(0, restoreY);
    }
  };
};

export const useScrollLock = (isLocked) => {
  useEffect(() => {
    if (!isLocked) return undefined;
    return acquireScrollLock();
  }, [isLocked]);
};
