import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import { CARD_STYLE_CLASS } from '../ui/card.js';
import { photoInnerRadius, photoLayerStyle } from '../lib/photoRotation.js';

const DRAG_THRESHOLD_PX = 6;
const CARD_SIZE = 168;
const PHOTO_BOX_SIZE = 156;
const PHOTO_BOX_INSET = 6;
const FADE_DURATION_MS = 400;

// `.ease()` is a GNOME Shell runtime convenience (monkey-patched onto
// Clutter.Actor.prototype by js/ui/environment.js), not a native Clutter
// method -- confirmed by reading that file directly. It only exists
// inside a running GNOME Shell process.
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
        this._cornerRadius = cornerRadius;

        this.actor = new St.Widget({
            style_class: CARD_STYLE_CLASS,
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

        // Each layer's own `background-image` + `border-radius` (set via
        // photoLayerStyle) does the cover-crop and the rounding together,
        // using St's own CSS background painting -- the same mechanism
        // `.gw-card` already relies on. A St.ImageContent/Cogl approach
        // was tried first and abandoned: it never rounded (border-radius
        // only shapes an actor's own background, not its children's
        // painted content) and depended on an un-live-tested
        // global.stage/Cogl.Context call chain this avoids entirely.
        this._layerA = new St.Widget({ opacity: 0, width: PHOTO_BOX_SIZE, height: PHOTO_BOX_SIZE });
        this._layerB = new St.Widget({ opacity: 0, width: PHOTO_BOX_SIZE, height: PHOTO_BOX_SIZE });
        this._photoBox.add_child(this._layerA);
        this._photoBox.add_child(this._layerB);
        this._activeLayer = this._layerA;
        this._layerThumbnail = new Map([[this._layerA, null], [this._layerB, null]]);

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    setPhoto(thumbnailPath) {
        const incoming = this._activeLayer === this._layerA ? this._layerB : this._layerA;
        const outgoing = this._activeLayer;

        this._applyThumbnail(incoming, thumbnailPath);

        fadeTo(incoming, 255);
        fadeTo(outgoing, 0);

        this._activeLayer = incoming;
    }

    _applyThumbnail(layer, thumbnailPath) {
        this._layerThumbnail.set(layer, thumbnailPath);
        layer.set_style(photoLayerStyle(thumbnailPath, photoInnerRadius(this._cornerRadius)));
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
        this._cornerRadius = px;
        this.actor.set_style(`border-radius: ${px}px;`);
        this._photoBox.set_style(`border-radius: ${photoInnerRadius(px)}px;`);

        // Re-apply to any layer already showing a photo, so the picture's
        // rounding stays concentric with the card's outer radius even
        // when the radius changes live, not just at construction time.
        for (const layer of [this._layerA, this._layerB]) {
            const thumbnailPath = this._layerThumbnail.get(layer);
            if (thumbnailPath)
                this._applyThumbnail(layer, thumbnailPath);
        }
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
