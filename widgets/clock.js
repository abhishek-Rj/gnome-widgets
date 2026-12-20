import St from 'gi://St';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';

const DRAG_THRESHOLD_PX = 6;

export const ClockWidget = GObject.registerClass({
    Signals: {
        'position-changed': { param_types: [GObject.TYPE_INT, GObject.TYPE_INT] },
    },
}, class ClockWidget extends GObject.Object {
    _init(cornerRadius, theme) {
        super._init();

        this._themeClass = null;
        this._grab = null;
        this._dragging = false;
        this._dragStart = null;
        this._actorStart = null;

        this.actor = new St.Widget({
            style_class: 'gw-card',
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
        });

        this._label = new St.Label({ style_class: 'gw-clock-label' });
        this.actor.add_child(this._label);

        this.actor.add_effect_with_name('blur', new Shell.BlurEffect({
            brightness: 0.6,
            radius: 30,
            mode: Shell.BlurMode.BACKGROUND,
        }));

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);
        this._updateLabel();

        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._updateLabel();
            return GLib.SOURCE_CONTINUE;
        });

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    _updateLabel() {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        this._label.set_text(`${hh}:${mm}:${ss}`);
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
        this._themeClass = theme === 'dark' ? 'gw-theme-dark' : 'gw-theme-light';
        this.actor.add_style_class_name(this._themeClass);
    }

    destroy() {
        GLib.source_remove(this._timeoutId);
        this.actor.disconnect(this._pressId);
        this.actor.disconnect(this._motionId);
        this.actor.disconnect(this._releaseId);
        this.actor.destroy();
    }
});
