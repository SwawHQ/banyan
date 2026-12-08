import { readAnchor } from './navigation-state.contract.js';

const CANVAS_NAVIGATION_KEY = 'shycomet:canvas-navigation';

export function saveCanvasPosition(href, clipped = false) {
    try {
        sessionStorage[CANVAS_NAVIGATION_KEY] = JSON.stringify({
            source: location.href.split('#')[0],
            target: new URL(href, location.href).href,
            x: window.visualViewport?.pageLeft ?? scrollX,
            clipped
        });
    } catch { /* Navigation remains usable when storage is unavailable. */ }
}

// Carry only the horizontal position of one same-tab collection navigation.
// History traversal and reload keep the browser's native horizontal restoration.
export function initCanvasPosition() {
    const root = document.documentElement;
    const rtl = root.dir === 'rtl';
    let pending;
    try {
        const raw = sessionStorage[CANVAS_NAVIGATION_KEY];
        delete sessionStorage[CANVAS_NAVIGATION_KEY];
        pending = JSON.parse(raw);
    } catch { /* Navigation remains usable when storage is unavailable. */ }

    // Window bubbling runs after the collection's sorting/link handlers.
    window.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0
            || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest?.('[data-list-entry][href], [data-slot="breadcrumb"] a[href]');
        if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
        if (link.origin !== location.origin || readAnchor(link.hash)) return;
        if (link.pathname === location.pathname && link.search === location.search) return;
        saveCanvasPosition(link.href);
    });

    const navigation = performance.getEntriesByType('navigation')[0];
    if (navigation?.type !== 'navigate' || readAnchor(location.hash)) return;
    const carry = pending?.target === location.href && pending.source === document.referrer
        && Number.isFinite(pending.x) && pending.x * (rtl ? -1 : 1) > 0;
    if (!carry && !rtl) return;
    const targetX = carry ? pending.x : 0;

    const lifecycle = new AbortController();
    const options = { capture: true, passive: true, signal: lifecycle.signal };
    function stop() {
        observer.disconnect();
        lifecycle.abort();
    }
    const observer = new MutationObserver(() => {
        const main = document.getElementById('main');
        if (!main) return;
        if (pending?.clipped && main.matches('.page-shell') && !main.querySelector('.page-rail')) return;
        stop();
        // Early user input, an anchor or native restoration takes priority.
        if (readAnchor(location.hash) || (!rtl && (window.visualViewport?.pageLeft ?? scrollX))
            || (window.visualViewport?.pageTop ?? scrollY)) return;

        // Use the existing main track as a native scroll target at the requested x.
        // scrollIntoView moves the visual viewport too, unlike scrollTo on mobile.
        const rect = main.getBoundingClientRect();
        const start = rtl ? root.clientWidth - rect.right : rect.left;
        // Mobile RTL can start with its visual viewport at the canvas end.
        main.style.scrollMarginInlineStart = `${start + (scrollX - targetX) * (rtl ? -1 : 1)}px`;
        main.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' });
        main.style.scrollMarginInlineStart = '';
        if (carry && pending.clipped && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const delta = (window.visualViewport?.pageLeft ?? scrollX) - targetX;
            if (Math.abs(delta) > 1) {
                // The shell supplies the scroll extent. Move its visible tracks inside it.
                const tracks = main.closest('.page-shell').querySelectorAll('.page-rail, [data-breadcrumb-column], .reading-group');
                for (const track of tracks) {
                    track.animate([{ transform: `translateX(${delta}px)` }, { transform: 'none' }],
                        { duration: 70, easing: 'ease-in-out' });
                }
            }
        }
    });
    for (const name of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
        window.addEventListener(name, stop, options);
    }
    window.addEventListener('pagehide', stop, options);
    observer.observe(document.documentElement, { childList: true, subtree: true });
}
