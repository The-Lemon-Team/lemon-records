# Lemon Records (Tops) — Project Guidelines

- **Component Architecture & SOLID:** Follow Angular 18 standalone (`ChangeDetectionStrategy.OnPush`, `input()`, `output()`, `@if`, `@for ... track`, `inject()`), external `templateUrl`, and keep `.ts` <= 250 lines and `.html` <= 250 lines.
- **Modal Dialogs:** Use `ModalOverlayDirective` (`appModalOverlay`) with `Escape` dismissal, mousedown-origin backdrop dismissal, clean state reset on close, and `role="dialog"`, `aria-modal="true"`, `aria-labelledby`.
- **Inter-Service Communication:** Use `@lemon/stack-bus` (NATS `lemon.lemon-records.*`) and `lemon-core` flows (`CONTEXT`, `PROJECTION`, `MUTEX`, `BATCH`, `OBSERVER`), never direct cross-DB queries or inter-service SSE subscriptions.
- **Free 2D Canvas:** Preserve the cartoon sky vibes, SVG horizon landscapes, and bubble card aesthetics without any timeline underline/road bar, hour grid, or bottom-tethered candlestick stems.
