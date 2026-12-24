import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import { CARD_STYLE_CLASS } from '../ui/card.js';
import { connectRepaint } from '../ui/drawing.js';
import { isWeekendColumn } from '../lib/calendarGrid.js';
import { averageHours, averageParts, chartScale, barHeight } from '../lib/screenTime.js';

const DRAG_THRESHOLD_PX = 6;
const CARD_SIZE = 168;
const PADDING = 16;
const CONTENT_WIDTH = CARD_SIZE - 2 * PADDING;
const COLUMN_WIDTH = CONTENT_WIDTH / 7;

// Measured from docs/design/screentime/references/png/. The renders place the
// chart and weekday row 4px lower than SCREENTIME_DESIGN.md section 6 says.
const LABEL_CENTER_Y = 23;
const VALUE_CENTER_Y = 49;
const CHART_BASELINE_Y = 134;
const WEEKDAY_CENTER_Y = 144;

const BAR_WIDTH = 12;
const BAR_RADIUS = 4;
const STUB_HEIGHT = 4;
const STUB_RADIUS = 2;
const TODAY_CIRCLE_SIZE = 16;
const LABEL_SIZE = 10;
const VALUE_SIZE = 30;
const UNIT_SIZE = 16;
const WEEKDAY_SIZE = 10;
const UNIT_GAP_AFTER = 5;

// The family name inside assets/fonts/Inter_18pt-Bold.ttf, not plain "Inter".
const FONT_FAMILY = 'Inter 18pt';
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// Exact tokens from docs/design/screentime/references/tokens.css.
const COLOR = {
    light: {
        ink: [0x17 / 255, 0x18 / 255, 0x1a / 255, 1],
        ink2: [0x5f / 255, 0x63 / 255, 0x68 / 255, 1],
        averageLine: [0x5f / 255, 0x63 / 255, 0x68 / 255, 0.75],
        stub: [23 / 255, 24 / 255, 26 / 255, 0.08],
        today: [0x08 / 255, 0x68 / 255, 0xe8 / 255, 1],
        past: [8 / 255, 104 / 255, 232 / 255, 0.38],
        onToday: [1, 1, 1, 1],
    },
    dark: {
        ink: [0xf2 / 255, 0xf4 / 255, 0xf2 / 255, 1],
        ink2: [0xb4 / 255, 0xbb / 255, 0xb6 / 255, 1],
        averageLine: [0xb4 / 255, 0xbb / 255, 0xb6 / 255, 0.75],
        stub: [1, 1, 1, 0.10],
        today: [0x40 / 255, 0x9c / 255, 0xff / 255, 1],
        past: [64 / 255, 156 / 255, 255 / 255, 0.42],
        onToday: [0x0b / 255, 0x0d / 255, 0x0f / 255, 1],
    },
};

function fillRoundedRect(cr, x, y, width, height, radius, color) {
    const r = Math.min(radius, width / 2, height / 2);
    cr.newSubPath();
    cr.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, 3 * Math.PI / 2);
    cr.closePath();
    cr.setSourceRGBA(...color);
    cr.fill();
}

function columnCenterX(column) {
    return PADDING + (column + 0.5) * COLUMN_WIDTH;
}

export const ScreenTimeWidget = GObject.registerClass({
    Signals: {
        'position-changed': { param_types: [GObject.TYPE_INT, GObject.TYPE_INT] },
    },
}, class ScreenTimeWidget extends GObject.Object {
    _init(cornerRadius, theme) {
        super._init();

        this._themeClass = null;
        this._theme = theme;
        this._grab = null;
        this._dragging = false;
        this._dragStart = null;
        this._actorStart = null;
        // One entry per day from Sunday to today, so the last one is today.
        this._hours = new Array(new Date().getDay() + 1).fill(0);

        this.actor = new St.Widget({
            style_class: CARD_STYLE_CLASS,
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            width: CARD_SIZE,
            height: CARD_SIZE,
            clip_to_allocation: true,
        });

        this._face = new St.DrawingArea({ x_expand: true, y_expand: true });
        connectRepaint(this._face, area => this._repaint(area));
        this.actor.add_child(this._face);

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    setHours(hours) {
        this._hours = hours;
        this._face.queue_repaint();
    }

    _repaint(area) {
        const cr = area.get_context();
        const colors = COLOR[this._theme === 'dark' ? 'dark' : 'light'];

        this._drawLabel(cr, area, colors);
        this._drawValue(cr, area, colors);
        this._drawChart(cr, colors);
        this._drawWeekdays(cr, area, colors);

        cr.$dispose();
    }

    _drawLabel(cr, area, colors) {
        const layout = this._layoutText(cr, area, 'DAILY AVERAGE', LABEL_SIZE, 0.08);
        const [, height] = layout.get_pixel_size();
        this._paintLayout(cr, layout, PADDING, LABEL_CENTER_Y - height / 2, colors.ink2);
    }

    _drawValue(cr, area, colors) {
        const { h, m } = averageParts(this._hours);
        const pieces = [
            { text: String(h), size: VALUE_SIZE, color: colors.ink },
            { text: 'h', size: UNIT_SIZE, color: colors.ink2, unit: true },
            { text: String(m), size: VALUE_SIZE, color: colors.ink },
            { text: 'm', size: UNIT_SIZE, color: colors.ink2, unit: true },
        ];

        let x = PADDING;
        let baselineY = null;
        for (const { text, size, color, unit } of pieces) {
            const layout = this._layoutText(cr, area, text, size);
            const [width, height] = layout.get_pixel_size();
            const ascent = layout.get_baseline() / Pango.SCALE;
            // The first digits set the baseline that everything else sits on.
            baselineY ??= VALUE_CENTER_Y - height / 2 + ascent;

            this._paintLayout(cr, layout, x, baselineY - ascent, color);
            x += width + (unit ? UNIT_GAP_AFTER : 0);
        }
    }

    _drawChart(cr, colors) {
        const scale = chartScale(this._hours);
        const today = this._hours.length - 1;

        for (let column = 0; column < 7; column++) {
            const x = columnCenterX(column) - BAR_WIDTH / 2;
            const height = column <= today ? barHeight(this._hours[column], scale) : 0;
            if (height > 0) {
                fillRoundedRect(cr, x, CHART_BASELINE_Y - height, BAR_WIDTH, height, BAR_RADIUS,
                    column === today ? colors.today : colors.past);
            } else {
                fillRoundedRect(cr, x, CHART_BASELINE_Y - STUB_HEIGHT, BAR_WIDTH, STUB_HEIGHT,
                    STUB_RADIUS, colors.stub);
            }
        }

        const lineHeight = barHeight(averageHours(this._hours), scale);
        if (lineHeight > 0) {
            // Half a pixel keeps the 1px line on one row instead of blurred over two.
            const y = Math.round(CHART_BASELINE_Y - lineHeight) - 0.5;
            cr.setSourceRGBA(...colors.averageLine);
            cr.setLineWidth(1);
            cr.setDash([3, 2], 0);
            cr.moveTo(PADDING, y);
            cr.lineTo(PADDING + CONTENT_WIDTH, y);
            cr.stroke();
            cr.setDash([], 0);
        }
    }

    _drawWeekdays(cr, area, colors) {
        const today = this._hours.length - 1;
        for (let column = 0; column < 7; column++) {
            const centerX = columnCenterX(column);
            let color = isWeekendColumn(column) ? colors.ink2 : colors.ink;
            if (column === today) {
                cr.setSourceRGBA(...colors.today);
                cr.arc(centerX, WEEKDAY_CENTER_Y, TODAY_CIRCLE_SIZE / 2, 0, 2 * Math.PI);
                cr.fill();
                color = colors.onToday;
            }

            const layout = this._layoutText(cr, area, WEEKDAY_LETTERS[column], WEEKDAY_SIZE);
            const [width, height] = layout.get_pixel_size();
            this._paintLayout(cr, layout, centerX - width / 2, WEEKDAY_CENTER_Y - height / 2, color);
        }
    }

    // `spacing` is letter spacing as a fraction of the text size.
    _layoutText(cr, area, text, size, spacing = 0) {
        // Forced in code because the CSS font-family cascade is unreliable here.
        const font = area.get_theme_node().get_font().copy();
        font.set_family(FONT_FAMILY);
        font.set_weight(Pango.Weight.BOLD);
        font.set_absolute_size(size * Pango.SCALE);

        const layout = PangoCairo.create_layout(cr);
        layout.set_font_description(font);
        // tnum gives every digit the same width, so the value does not shift.
        layout.set_attributes(Pango.AttrList.from_string(
            `0 -1 font-features "tnum=1", 0 -1 letter-spacing ${Math.round(spacing * size * Pango.SCALE)}`));
        layout.set_text(text, -1);
        return layout;
    }

    _paintLayout(cr, layout, x, y, color) {
        cr.setSourceRGBA(...color);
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
        this.actor.disconnect(this._pressId);
        this.actor.disconnect(this._motionId);
        this.actor.disconnect(this._releaseId);
        this.actor.destroy();
    }
});
