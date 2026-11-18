// Sets --px/--py on hovered pictures for the corner-mark drift in media.css. Measured from where the pointer was once
// the marks finished their entrance, not from the centre, so they don't jump. Mouse only, no reduced motion.
const PICTURES = ".media-corners, .zoom-image";
// a bit longer than --dur-base, the marks' entrance
const SETTLE_MS = 320;
let installed = false;

export function installParallax() {
    if (installed || typeof window === "undefined") return;
    installed = true;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let frame = 0;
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
            // keep the origin under the pointer until the entrance is done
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
