# Screen time widget, project context

Build one GNOME desktop widget: the average screen time per day for the current week, in a macOS Screen Time style. The full visual specification is `SCREENTIME_DESIGN.md`. Read it before writing code. Exact numbers are in `references/tokens.css`. Look at `references/png/screentime-light.png` and `screentime-dark.png` for the target.

## Environment

- Arch Linux, GNOME on Wayland.
- The widget is part of a set of desktop widgets that share one surface style. This task covers only the screen time widget. Reuse the project's existing shared surface, theme and radius code if it exists. Do not duplicate it and do not change it.

## Hard rules

1. Size is 168 x 168, outer corner radius 22 (the existing user setting for corner radius must still drive it), padding 16.
2. Theme follows the system. Light system theme gives a light translucent surface with dark text, dark system theme gives a dark translucent surface with light text. The blur is always on. Never add a solid fallback background.
3. Corners must be clean at every radius the user can choose: no sharp square remnants, no faint dark outline. Use an inset shadow for the edge ring, not a border. Mask the blur and clip all children to the same rounded shape.
4. Font is Inter weight 700 with tabular figures. Fallbacks Adwaita Sans, then Cantarell.
5. Bars use radius 4, 12px wide, 60px chart height, scale 6 hours (rescale to the next whole hour if a day goes over).
6. Use only the colours in `tokens.css`. Blue is for today and past bars only.
7. Never show raw errors on the widget. Keep the last good values if the data source fails.

## Workflow

- Ask the user which data source to use before writing the data layer (see section 11 of the design file). Do not pick one silently.
- Keep the data layer separate from drawing. The drawing code takes an array of hours per day (Sunday to today) and nothing else.
- Recompute the average every minute and at local midnight. Reset the week on Sunday at midnight.
- After building, compare against both reference PNGs at 2x and fix differences before moving on.

## Definition of done

The checklist in section 13 of `SCREENTIME_DESIGN.md` passes in both themes.
