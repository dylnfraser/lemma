/**
 * The picture-hover parallax (media.css): while the pointer is over a picture that opens the viewer, the corner marks
 * drift with it. The drift is measured from where the pointer was just after the marks finished appearing (SETTLE_MS
 * after it came onto the picture), not from the picture's centre: the marks spring in where they belong, hold still
 * while they do, and only then follow the pointer from wherever it has got to. It's written as --px/--py, the distance
 * travelled as a fraction of the picture's size (clamped to -0.5..0.5). The picture itself stays still. One listener
 * for the whole document, installed once; nothing for touch, or with reduced motion.
 */
const PICTURES = ".media-corners, .zoom-image";
// the marks' entrance (media.css: --dur-base) and a beat more
const SETTLE_MS = 320;
let installed = false;

export function installParallax() {
    if (installed || typeof window === "undefined") return;
    installed = true;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let frame = 0;
    // the picture under the pointer, when the pointer came onto it, and the point the drift is measured from (which
    // follows the pointer until the marks have settled)
    let current: { element: HTMLElement; since: number; x: number; y: number } | null = null;
    let pointer = { x: 0, y: 0 };

    const clamp = (value: number) => Math.max(-0.5, Math.min(0.5, value));

    function settle(element: HTMLElement) {
        element.style.removeProperty("--px");
        element.style.removeProperty("--py");
    }

    document.addEventListener(
        "pointermove",
        (event) => {
            if (event.pointerType !== "mouse" || !motion.matches) return;
            const element = (event.target as Element | null)?.closest?.<HTMLElement>(PICTURES) ?? null;
            if (current && current.element !== element) {
                settle(current.element);
                current = null;
            }
            if (!element) return;
            current ??= { element, since: event.timeStamp, x: event.clientX, y: event.clientY };
            pointer = { x: event.clientX, y: event.clientY };
            // still settling in: the reference point moves with the pointer, so the marks hold still
            if (event.timeStamp - current.since < SETTLE_MS) {
                current.x = pointer.x;
                current.y = pointer.y;
            }
            frame ||= requestAnimationFrame(() => {
                frame = 0;
                if (!current) return;
                const box = current.element.getBoundingClientRect();
                if (box.width === 0 || box.height === 0) return;
                current.element.style.setProperty("--px", clamp((pointer.x - current.x) / box.width).toFixed(3));
                current.element.style.setProperty("--py", clamp((pointer.y - current.y) / box.height).toFixed(3));
            });
        },
        { passive: true },
    );
}
