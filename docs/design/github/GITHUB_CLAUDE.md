# GitHub contribution graph widget, project context

One GNOME desktop widget: GitHub contributions as a grid of dots. It is already built. The full visual specification is `GITHUB_DESIGN.md`; read it before changing the widget's look. Exact numbers are in `references/tokens.css`, and the target renders are in `references/png/`.

## Code

`lib/githubContributions.js` and `lib/githubCache.js` (parsing, levels, layout), `ui/githubFetch.js` (download and cache) and `widgets/githubGraph.js` (drawing).

## Hard rules

1. Size is 352 x 168, padding 16.
2. Only dots: no title, legend, counts or tooltips.
3. Levels come from quartiles of the user's own non zero days, never fixed thresholds.
4. Never ask for a token. Keep the cached graph if a refresh fails.
5. Theme follows the system, live. Cards are solid, with no blur.
6. The shared corner radius setting (0 to 40) must keep working.
7. Use only the colours in `references/tokens.css`.
8. Never show raw errors on the widget.

## Definition of done

The checklist in section 5 of `GITHUB_DESIGN.md` passes in both themes, and `npm test` passes.
