import St from 'gi://St';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import {
    parseIsoDate, buildCalendarWeeks, monthLabel, isWeekendColumn, calendarCellMetrics,
} from '../lib/calendarGrid.js';

const DRAG_THRESHOLD_PX = 6;
const CARD_SIZE = 168;
// DESIGN.md specifies 16px padding (matching the other three widgets),
// but the user found it too much whitespace live and asked to reduce it
// specifically for this widget -- a deliberate deviation, not a bug.
const PADDING = 12;
const MONTH_LABEL_HEIGHT = 14;
const MONTH_WEEKDAY_GAP = 6;
const WEEKDAY_ROW_HEIGHT = 12;
const WEEKDAY_GRID_GAP = 4;
const GRID_CONTENT_WIDTH = CARD_SIZE - 2 * PADDING;
const GRID_COLUMNS = 7;
const MONTH_LABEL_SIZE = 11;
const WEEKDAY_LABEL_SIZE = 10;
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// Exact tokens from docs/design/references/tokens.css.
const COLOR = {
    light: {
        ink: [0x17 / 255, 0x18 / 255, 0x1a / 255],
        ink2: [0x5f / 255, 0x63 / 255, 0x68 / 255],
        redText: [0xb8 / 255, 0x21 / 255, 0x1b / 255],
    },
    dark: {
        ink: [0xf2 / 255, 0xf4 / 255, 0xf2 / 255],
        ink2: [0xb4 / 255, 0xbb / 255, 0xb6 / 255],
        redText: [0xff / 255, 0x92 / 255, 0x88 / 255],
    },
};
const RED = [0xc8 / 255, 0x26 / 255, 0x1f / 255];
const ON_ACCENT = [1, 1, 1];

export const CalendarWidget = GObject.registerClass({
    Signals: {
        'position-changed': { param_types: [GObject.TYPE_INT, GObject.TYPE_INT] },
    },
}, class CalendarWidget extends GObject.Object {
    _init(cornerRadius, theme) {
        super._init();

        this._themeClass = null;
        this._theme = theme;
        this._grab = null;
        this._dragging = false;
        this._dragStart = null;
        this._actorStart = null;

        this.actor = new St.Widget({
            style_class: 'gw-card',
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            width: CARD_SIZE,
            height: CARD_SIZE,
            clip_to_allocation: true,
        });

        this._face = new St.DrawingArea({ x_expand: true, y_expand: true });
        this._face.connect('repaint', area => this._repaint(area));
        this.actor.add_child(this._face);

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);
        this._scheduleTick();

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    _scheduleTick() {
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
            this._face.queue_repaint();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _repaint(area) {
        const cr = area.get_context();
        const colors = COLOR[this._theme === 'dark' ? 'dark' : 'light'];

        const todayIso = GLib.DateTime.new_now_local().format('%Y-%m-%d');
        const { year, month, day: today } = parseIsoDate(todayIso);
        const weeks = buildCalendarWeeks(year, month);
        const { circleSize, numeralSize } = calendarCellMetrics(weeks.length);

        this._drawMonthLabel(cr, area, monthLabel(month), colors);
        this._drawWeekdayRow(cr, area, colors);
        this._drawGrid(cr, area, weeks, today, circleSize, numeralSize, colors);

        cr.$dispose();
    }

    _drawMonthLabel(cr, area, text, colors) {
        const { width: textWidth, height: textHeight, layout } =
            this._layoutText(area, text, MONTH_LABEL_SIZE, true);
        const y = PADDING + (MONTH_LABEL_HEIGHT - textHeight) / 2;
        this._paintLayout(cr, layout, PADDING, y, colors.redText);
    }

    _drawWeekdayRow(cr, area, colors) {
        const columnWidth = GRID_CONTENT_WIDTH / GRID_COLUMNS;
        const rowY = PADDING + MONTH_LABEL_HEIGHT + MONTH_WEEKDAY_GAP;

        for (let col = 0; col < GRID_COLUMNS; col++) {
            const color = isWeekendColumn(col) ? colors.ink2 : colors.ink;
            const { width: textWidth, height: textHeight, layout } =
                this._layoutText(area, WEEKDAY_LETTERS[col], WEEKDAY_LABEL_SIZE, true);
            const cellX = PADDING + col * columnWidth;
            const x = cellX + (columnWidth - textWidth) / 2;
            const y = rowY + (WEEKDAY_ROW_HEIGHT - textHeight) / 2;
            this._paintLayout(cr, layout, x, y, color);
        }
    }

    _drawGrid(cr, area, weeks, today, circleSize, numeralSize, colors) {
        const columnWidth = GRID_CONTENT_WIDTH / GRID_COLUMNS;
        const gridTop = PADDING + MONTH_LABEL_HEIGHT + MONTH_WEEKDAY_GAP + WEEKDAY_ROW_HEIGHT + WEEKDAY_GRID_GAP;
        const gridHeight = CARD_SIZE - PADDING - gridTop;
        const rowHeight = gridHeight / weeks.length;

        for (let row = 0; row < weeks.length; row++) {
            for (let col = 0; col < GRID_COLUMNS; col++) {
                const dayNumber = weeks[row][col];
                if (dayNumber === null)
                    continue;

                const cellX = PADDING + col * columnWidth;
                const cellY = gridTop + row * rowHeight;
                const cellCenterX = cellX + columnWidth / 2;
                const cellCenterY = cellY + rowHeight / 2;
                const isToday = dayNumber === today;

                if (isToday) {
                    cr.setSourceRGBA(RED[0], RED[1], RED[2], 1);
                    cr.arc(cellCenterX, cellCenterY, circleSize / 2, 0, 2 * Math.PI);
                    cr.fill();
                }

                const isWeekend = isWeekendColumn(col);
                const color = isToday ? ON_ACCENT : isWeekend ? colors.ink2 : colors.ink;
                // The reference renders show weekday-column numerals bold and
                // weekend-column numerals regular weight -- a genuine stroke-
                // weight difference, not just the lighter --ink-2 color
                // reading as thinner. DESIGN.md's text only calls out color.
                const bold = isToday || !isWeekend;
                const { width: textWidth, height: textHeight, layout } =
                    this._layoutText(area, String(dayNumber), numeralSize, bold);
                this._paintLayout(cr, layout, cellCenterX - textWidth / 2, cellCenterY - textHeight / 2, color);
            }
        }
    }

    _layoutText(area, text, size, bold) {
        // .gw-card's CSS font-family is "Inter, Adwaita Sans, Cantarell,
        // sans-serif", but Inter isn't installed on this system and Pango
        // falls back to fontconfig's own default (Noto Sans) rather than
        // walking the rest of that list -- the same class of CSS-cascade
        // unreliability already documented for the clock widget. Force the
        // family fontconfig actually has, rather than trust the cascade.
        const font = area.get_theme_node().get_font().copy();
        font.set_family('Adwaita Sans');
        font.set_absolute_size(size * Pango.SCALE);
        if (bold)
            font.set_weight(Pango.Weight.BOLD);

        const layout = PangoCairo.create_layout(area.get_context());
        layout.set_font_description(font);
        layout.set_text(text, -1);
        const [width, height] = layout.get_pixel_size();
        return { width, height, layout };
    }

    _paintLayout(cr, layout, x, y, [r, g, b]) {
        cr.setSourceRGBA(r, g, b, 1);
        cr.moveTo(Math.round(x), Math.round(y));
        PangoCairo.show_layout(cr, layout);
    }

    _onButtonPress(actor, event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY)
            return Clutter.EVENT_PROPAGATE;

        this._dragStart = event.get_coords();
        this._actorStart = actor.get_position();
        this._dragging = false;
        this._grab = global.stage.grab(actor);
        return Clutter.EVENT_STOP;
    }

    _onMotion(actor, event) {
        if (!this._grab)
            return Clutter.EVENT_PROPAGATE;

        const [x, y] = event.get_coords();
        const dx = x - this._dragStart[0];
        const dy = y - this._dragStart[1];

        if (!this._dragging && exceedsDragThreshold(dx, dy, DRAG_THRESHOLD_PX))
            this._dragging = true;

        if (this._dragging)
            actor.set_position(this._actorStart[0] + dx, this._actorStart[1] + dy);

        return Clutter.EVENT_STOP;
    }

    _onButtonRelease(actor, _event) {
        if (!this._grab)
            return Clutter.EVENT_PROPAGATE;

        this._grab.dismiss();
        this._grab = null;

        if (this._dragging) {
            this._dragging = false;

            const [x, y] = actor.get_position();
            const candidateRect = { x, y, width: actor.get_width(), height: actor.get_height() };
            const occupied = getOccupiedRects();
            const collides = occupied.some(rect => rectsOverlap(candidateRect, rect));

            if (collides) {
                actor.set_position(this._actorStart[0], this._actorStart[1]);
            } else {
                this.emit('position-changed', x, y);
            }
        }

        return Clutter.EVENT_STOP;
    }

    setCornerRadius(px) {
        this.actor.set_style(`border-radius: ${px}px;`);
        this._face.queue_repaint();
    }

    setTheme(theme) {
        if (this._themeClass)
            this.actor.remove_style_class_name(this._themeClass);
        this._theme = theme;
        this._themeClass = theme === 'dark' ? 'gw-theme-dark' : 'gw-theme-light';
        this.actor.add_style_class_name(this._themeClass);
        this._face.queue_repaint();
    }

    destroy() {
        GLib.source_remove(this._timeoutId);
        this.actor.disconnect(this._pressId);
        this.actor.disconnect(this._motionId);
        this.actor.disconnect(this._releaseId);
        this.actor.destroy();
    }
});
