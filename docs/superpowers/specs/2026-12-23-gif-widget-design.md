# GIF widget: design

## Intent

Play one GIF from the user's computer on the desktop, in a loop, framed like
the photo booth. The look is fixed by `docs/design/gif/GIFWIDGET_DESIGN.md`
(the "visual spec"). This document covers what the user changed and what that
spec left open.

## Decided by the user

- One GIF widget, never two. Its shape is square (168x168) or wide (352x168).
- The GIF is a local file. Nothing is downloaded.
- Frames are resized once in JavaScript and all kept in memory. Nothing is
  saved to disk and there is no helper program.

## Non-goals

Web links, several GIFs, video, sound, playback controls.

## Settings

| Key | Type | Default |
|---|---|---|
| `gif-enabled` | bool | false |
| `gif-x`, `gif-y` | int | -1 (first position 408, 40) |
| `gif-path` | string | empty |
| `gif-shape` | `square` or `wide` | `square` |
| `gif-fit` | `cover` or `contain` | `cover` |
| `gif-reload-nonce` | int | 0 |

Preferences get a "GIF" switch and a "GIF" group: file location box with a
Browse button, Shape, Fit, Reload. The location is trimmed; `~/` and `file://`
locations also work.

## How it plays

1. Check the file size, then read it without blocking the desktop.
2. Read the header ourselves: is it a GIF, its size, its number of frames.
   This happens before decoding, so a huge GIF never reaches the decoder.
3. Decode with GdkPixbuf, passing only the part step 2 checked. It loads in a
   background thread; newer versions decode the later frames as they are due.
4. During the first loop, resize each frame when it is due, round its corners,
   and keep it. After the last frame, free the original.
5. Later loops only reuse the kept frames.

Measured inside GNOME Shell 51.2, headless, 60 frames per GIF:

| GIF | Per frame, first loop | Showing a kept frame |
|---|---|---|
| 480x360 | 3 ms average, 15 to 43 ms worst | under 0.2 ms |
| 1280x720 | 14 ms average, 29 ms worst | under 0.2 ms |

So an HD GIF may stutter slightly during its first loop only.

Rounded corners are written into each frame's own transparency. St does not
clip a child to a rounded shape; this was rendered in the headless Shell at
radius 22 and 40 with clean corners.

## Limits

GdkPixbuf holds every decoded frame during the first loop, so a small file can
still need a lot of memory. "GIF is too large" is shown when any of these is
passed:

- file over 15 MB
- width x height x 4 x frames over 300 MB (freed after the first loop)
- resized frames over 200 MB (kept while playing): about 940 wide or 2050
  square frames at normal scale, a quarter of that at 200% scaling

## Playback rules

- Loop forever, whatever loop count the file has. Honour each frame's delay;
  10 ms or less becomes 100 ms.
- First frame only when GNOME's animations are off, updated live.
- Stop the timer while the widget is hidden or switched off. GNOME disables
  extensions on the lock screen, so a locked screen stops it too.
- Changing file, shape, fit, radius, scale or pressing Reload loads again.
  The current GIF stays up until the new one is ready. Radius changes wait
  300 ms so dragging the setting does not reload repeatedly.

## States and words

The visual spec's three states, with these words:

| State | Title | Wide text | Square text |
|---|---|---|---|
| Empty | Choose a GIF | Pick a GIF file in the widget settings and it plays here. | in widget settings |
| Loading | Loading GIF | Reading the file. | (none) |
| Missing or unreadable | Could not load GIF | Check the file location in the widget settings. | Check the location |
| Not a GIF | Not a GIF | That file is not a GIF. Choose a .gif file. | Choose a .gif file |
| Too large | GIF is too large | Use a smaller or shorter GIF. | Use a smaller one |

Raw errors go to the log only, without the file's location.

## Differences from the visual spec

- Solid card, no blur; radius from the shared setting; Inter Bold for all text
  because only Bold is bundled.
- "Too large" does not say 15 MB, because length can also be the cause.
- Pausing when only the display is off is left out: GNOME normally locks then.

## Approaches considered

1. **Resized frames in memory, shown through `St.ImageContent` (chosen).**
2. **Resized PNG files on disk.** Slower to make (about 28 ms a frame), and
   the user prefers memory.
3. **Cairo drawing.** GNOME Shell's JavaScript has no way to give Cairo raw
   pixels without going through PNG.
