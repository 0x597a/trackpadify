"use strict";
// Google Maps renders either a canvas or a temporary tile overlay.
(() => {
    let x = 0, y = 0, last = -Infinity;
    let release;
    const finish = () => {
        if (!release)
            return;
        window.clearTimeout(release.timer);
        release.up();
        release = undefined;
    };
    window.addEventListener('blur', finish);
    window.addEventListener('mousedown', (e) => {
        if (e.isTrusted)
            finish();
    }, true);
    window.addEventListener('wheel', (event) => {
        if (event.defaultPrevented ||
            !event.cancelable ||
            event.deltaMode !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey ||
            event.buttons ||
            !(event.deltaX || event.deltaY))
            return;
        if (!(event.target instanceof Element))
            return;
        const surface = event.target.closest('canvas.mAWRAc, .Dn7b2c');
        if (!surface)
            return;
        event.preventDefault();
        event.stopImmediatePropagation();
        // Maps treats short drags as clicks, which can trigger double-click zoom.
        if (event.timeStamp - last > 180)
            x = y = 0;
        last = event.timeStamp;
        x += event.deltaX;
        y += event.deltaY;
        if (Math.max(Math.abs(x), Math.abs(y)) < 16)
            return;
        finish();
        const dx = x, dy = y;
        const drag = (type, fraction, buttons) => surface.dispatchEvent(new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            view: window,
            buttons,
            clientX: event.clientX - Math.round(dx * fraction),
            clientY: event.clientY - Math.round(dy * fraction),
        }));
        drag('mousedown', 0, 1);
        // Start with an intermediate move so Maps recognizes a drag.
        drag('mousemove', 0.5, 1);
        drag('mousemove', 1, 1);
        // Pause before release to avoid adding Maps inertia to the gesture.
        release = { up: () => drag('mouseup', 1, 0), timer: window.setTimeout(finish, 140) };
        x = y = 0;
    }, { capture: true, passive: false });
})();
