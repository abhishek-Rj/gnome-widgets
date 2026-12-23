# Photo booth widget, project context

One GNOME desktop widget: rotating photos in a frame. It is already built. The full visual specification is `PHOTO_DESIGN.md`; read it before changing the widget's look. Exact numbers are in `references/tokens.css`, and the target renders are in `references/png/`.

## Code

`lib/photoRotation.js` (choosing photos, radius), `ui/photoLibrary.js` and `ui/photoThumbnails.js` (files) and `widgets/photoBooth.js` (drawing).

## Hard rules

1. Size is 168 x 168 with a 6px frame. The frame is padding, not a border.
2. Pictures fill the 156 x 156 slot, cropped and centred.
3. 400ms cross fade, no caption, no overlay.
4. Never change the user's photos; only write thumbnails to the cache folder.
5. Theme follows the system, live. Cards are solid, with no blur.
6. The shared corner radius setting (0 to 40) must keep working.
7. Use only the colours in `references/tokens.css`.
8. Never show raw errors on the widget.

## Definition of done

The checklist in section 5 of `PHOTO_DESIGN.md` passes in both themes, and `npm test` passes.
