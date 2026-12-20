import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import { computeCoverLayout, photoInnerRadius } from '../lib/photoRotation.js';

const DRAG_THRESHOLD_PX = 6;
const CARD_SIZE = 168;
const PHOTO_BOX_SIZE = 156;
const PHOTO_BOX_INSET = 6;
const FADE_DURATION_MS = 400;

// `.ease()` is a GNOME Shell runtime convenience (monkey-patched onto
// Clutter.Actor.prototype by js/ui/environment.js), not a native Clutter
// method -- confirmed by reading that file directly. It only exists
// inside a running GNOME Shell process, same as `global.stage` below.
function fadeTo(actor, opacity) {
    actor.remove_all_transitions();
    actor.ease({
        opacity,
        duration: FADE_DURATION_MS,
        mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
    });
}

export const PhotoBoothWidget = GObject.registerClass({
    Signals: {
        'position-changed': { param_types: [GObject.TYPE_INT, GObject.TYPE_INT] },
    },
}, class PhotoBoothWidget extends GObject.Object {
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
            layout_manager: new Clutter.FixedLayout(),
            reactive: true,
            width: CARD_SIZE,
            height: CARD_SIZE,
            clip_to_allocation: true,
        });

        this._photoBox = new St.Widget({
            layout_manager: new Clutter.FixedLayout(),
            clip_to_allocation: true,
        });
        this._photoBox.set_position(PHOTO_BOX_INSET, PHOTO_BOX_INSET);
        this._photoBox.set_size(PHOTO_BOX_SIZE, PHOTO_BOX_SIZE);
        this.actor.add_child(this._photoBox);

        this._layerA = new St.Widget({ opacity: 0 });
        this._layerB = new St.Widget({ opacity: 0 });
        this._photoBox.add_child(this._layerA);
        this._photoBox.add_child(this._layerB);
        this._activeLayer = this._layerA;

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    setPhoto(pixbuf) {
        const layout = computeCoverLayout(pixbuf.get_width(), pixbuf.get_height(), PHOTO_BOX_SIZE, PHOTO_BOX_SIZE);

        const coglContext = global.stage.context.get_backend().get_cogl_context();
        const pixels = pixbuf.read_pixel_bytes();
        const format = pixbuf.get_has_alpha() ? Cogl.PixelFormat.RGBA_8888 : Cogl.PixelFormat.RGB_888;
        const content = St.ImageContent.new_with_preferred_size(pixbuf.get_width(), pixbuf.get_height());
        content.set_bytes(
            coglContext, pixels, format,
            pixbuf.get_width(), pixbuf.get_height(), pixbuf.get_rowstride());

        const incoming = this._activeLayer === this._layerA ? this._layerB : this._layerA;
        const outgoing = this._activeLayer;

        incoming.set_content(content);
        incoming.set_position(layout.x, layout.y);
        incoming.set_size(layout.width, layout.height);

        fadeTo(incoming, 255);
        fadeTo(outgoing, 0);

        this._activeLayer = incoming;
    }

    showEmpty() {
        fadeTo(this._layerA, 0);
        fadeTo(this._layerB, 0);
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
        this._photoBox.set_style(`border-radius: ${photoInnerRadius(px)}px;`);
    }

    setTheme(theme) {
        if (this._themeClass)
            this.actor.remove_style_class_name(this._themeClass);
        this._theme = theme;
        this._themeClass = theme === 'dark' ? 'gw-theme-dark' : 'gw-theme-light';
        this.actor.add_style_class_name(this._themeClass);
    }

    destroy() {
        this.actor.disconnect(this._pressId);
        this.actor.disconnect(this._motionId);
        this.actor.disconnect(this._releaseId);
        this.actor.destroy();
    }
});
