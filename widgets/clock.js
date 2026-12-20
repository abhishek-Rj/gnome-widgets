import St from 'gi://St';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Cairo from 'gi://cairo';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import { formatClockTime, clockDigitFontSize } from '../lib/clockFormat.js';
import { CLOCK_TICKS } from '../lib/clockTicks.js';

const DRAG_THRESHOLD_PX = 6;
const CARD_SIZE = 168;

// Exact tokens from docs/design/references/tokens.css.
const TICK_COLOR = {
    light: { on: [0x17 / 255, 0x18 / 255, 0x1a / 255, 1], off: [0x17 / 255, 0x18 / 255, 0x1a / 255, 0.22] },
    dark: { on: [0xf2 / 255, 0xf4 / 255, 0xf2 / 255, 1], off: [0xf2 / 255, 0xf4 / 255, 0xf2 / 255, 0.26] },
};

export const ClockWidget = GObject.registerClass({
    Signals: {
        'position-changed': { param_types: [GObject.TYPE_INT, GObject.TYPE_INT] },
    },
}, class ClockWidget extends GObject.Object {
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
        });

        this._ticks = new St.DrawingArea({ x_expand: true, y_expand: true });
        this._ticks.connect('repaint', area => this._drawTicks(area));
        this.actor.add_child(this._ticks);

        this._label = new St.Label({
            style_class: 'gw-clock-label',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.actor.add_child(this._label);

        this.actor.add_effect_with_name('blur', new Shell.BlurEffect({
            brightness: 0.6,
            radius: 30,
            mode: Shell.BlurMode.BACKGROUND,
        }));

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);
        this._updateClock();
        this._scheduleNextMinute();

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    _updateClock() {
        const now = new Date();
        this._label.set_text(formatClockTime(now));
        this._label.set_style(`font-size: ${clockDigitFontSize(now)}px;`);
        this._ticks.queue_repaint();
    }

    _scheduleNextMinute() {
        const secondsUntilNextMinute = 60 - new Date().getSeconds();
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, secondsUntilNextMinute, () => {
            this._updateClock();
            this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
                this._updateClock();
                return GLib.SOURCE_CONTINUE;
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    _drawTicks(area) {
        const cr = area.get_context();
        const colors = TICK_COLOR[this._theme === 'dark' ? 'dark' : 'light'];
        const elapsedMinutes = new Date().getMinutes();
        cr.setLineCap(Cairo.LineCap.ROUND);

        for (let i = 0; i < CLOCK_TICKS.length; i++) {
            const tick = CLOCK_TICKS[i];
            const elapsed = i < elapsedMinutes;
            const [r, g, b, a] = elapsed ? colors.on : colors.off;
            cr.setLineWidth(elapsed ? 2.25 : 1.5);
            cr.setSourceRGBA(r, g, b, a);
            cr.moveTo(tick.x1, tick.y1);
            cr.lineTo(tick.x2, tick.y2);
            cr.stroke();
        }

        cr.$dispose();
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
    }

    setTheme(theme) {
        if (this._themeClass)
            this.actor.remove_style_class_name(this._themeClass);
        this._theme = theme;
        this._themeClass = theme === 'dark' ? 'gw-theme-dark' : 'gw-theme-light';
        this.actor.add_style_class_name(this._themeClass);
        this._ticks.queue_repaint();
    }

    destroy() {
        GLib.source_remove(this._timeoutId);
        this.actor.disconnect(this._pressId);
        this.actor.disconnect(this._motionId);
        this.actor.disconnect(this._releaseId);
        this.actor.destroy();
    }
});
