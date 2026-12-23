import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import { statusText } from '../lib/gif.js';

const DRAG_THRESHOLD_PX = 6;
const FRAME_WIDTH = 6;
const HEIGHT = 168;
const PULSE_LOW_OPACITY = 115; // 45%
const PULSE_HALF_MS = 700;
const FAILED_STATES = ['missing', 'notGif', 'tooLarge'];

// The family name inside assets/fonts/Inter_18pt-Bold.ttf, not plain "Inter".
const FONT_FAMILY = 'Inter 18pt';

// docs/design/gif/GIFWIDGET_DESIGN.md section 6. Line sizes are [text, line height].
const SHAPES = {
    square: {
        width: 168,
        badge: { width: 44, height: 32, radius: 10, text: 12, alert: 16 },
        badgeGap: 10,
        title: [12, 16],
        sub: [10, 14],
        subGap: 2,
    },
    wide: {
        width: 352,
        badge: { width: 64, height: 48, radius: 14, text: 16, alert: 18 },
        badgeGap: 16,
        title: [14, 18],
        sub: [11, 15],
        subGap: 4,
    },
};
const STATUS_PADDING = 16;
const BADGE_LINE_WIDTH = 2;
const BADGE_LETTER_SPACING = 0.04;
const ALERT_TEXT_SIZE = 11;

// Exact tokens from docs/design/gif/references/tokens.css.
const SLOT_COLOR = { light: '#cfe0cf', dark: '#2a3a2f' };
const COLOR = {
    light: {
        ink: [0x17 / 255, 0x18 / 255, 0x1a / 255],
        slotInk: [0x3d / 255, 0x4a / 255, 0x40 / 255],
    },
    dark: {
        ink: [0xf2 / 255, 0xf4 / 255, 0xf2 / 255],
        slotInk: [0xc9 / 255, 0xd4 / 255, 0xcc / 255],
    },
};
const ALERT_COLOR = [0xc8 / 255, 0x26 / 255, 0x1f / 255];
const WHITE = [1, 1, 1];

// GNOME 48 added a Cogl context as the first argument of set_bytes().
const NEEDS_COGL_CONTEXT = parseInt(Config.PACKAGE_VERSION) >= 48;

function showFrame(content, { bytes, width, height, stride }) {
    const args = [bytes, Cogl.PixelFormat.RGBA_8888, width, height, stride];
    if (NEEDS_COGL_CONTEXT)
        args.unshift(global.stage.context.get_backend().get_cogl_context());
    content.set_bytes(...args);
}

function roundedRectPath(cr, x, y, width, height, r) {
    cr.newSubPath();
    cr.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, 3 * Math.PI / 2);
    cr.closePath();
}

export const GifWidget = GObject.registerClass({
    Signals: {
        'position-changed': { param_types: [GObject.TYPE_INT, GObject.TYPE_INT] },
    },
}, class GifWidget extends GObject.Object {
    _init(cornerRadius, theme, shape) {
        super._init();

        this._themeClass = null;
        this._theme = theme;
        this._shape = shape;
        this._state = 'empty';
        this._frames = null;
        this._fit = 'cover';
        this._frameTimerId = null;
        this._grab = null;
        this._dragging = false;
        this._dragStart = null;
        this._actorStart = null;

        this.actor = new St.Widget({
            style_class: 'gw-card',
            layout_manager: new Clutter.FixedLayout(),
            reactive: true,
            clip_to_allocation: true,
        });

        this._slot = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
        this._slot.set_position(FRAME_WIDTH, FRAME_WIDTH);
        this.actor.add_child(this._slot);

        this._picture = new St.Widget({ visible: false });
        this._slot.add_child(this._picture);

        this._text = new St.DrawingArea();
        this._text.connect('repaint', area => this._repaintIfShown(area, this._repaintText));
        this._slot.add_child(this._text);

        // Separate from the text because it pulses while loading.
        this._badge = new St.DrawingArea();
        this._badge.connect('repaint', area => this._repaintIfShown(area, this._repaintBadge));
        this._slot.add_child(this._badge);

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);
        this.setShape(shape);

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    // The size a frame must have to fill the slot.
    static slotSize(shape) {
        return [SHAPES[shape].width - 2 * FRAME_WIDTH, HEIGHT - 2 * FRAME_WIDTH];
    }

    static slotRadius(cornerRadius) {
        return Math.max(0, cornerRadius - FRAME_WIDTH);
    }

    get isPlaying() {
        return this._frames !== null;
    }

    showStatus(state) {
        this.stop();
        this._state = state;
        this._updateSlot();
        this._layoutStatus();
        this._updatePulse();
    }

    // Loops the frames of a GifFrames, or holds the picture if there is one.
    play(frames, fit) {
        this.stop();
        this._frames = frames;
        this._fit = fit;

        // The first frame may fail to decode, so nothing is shown before it.
        const first = frames.frame(0);
        const [width, height] = GifWidget.slotSize(this._shape);
        this._picture.set_size(width, height);
        this._picture.set_content(
            St.ImageContent.new_with_preferred_size(first.width, first.height));
        this._updateSlot();
        this._updatePulse();
        this._showFrame(0);
    }

    stop() {
        if (this._frameTimerId) {
            GLib.source_remove(this._frameTimerId);
            this._frameTimerId = null;
        }
        this._frames = null;
        this._picture.set_content(null);
    }

    _showFrame(index) {
        const started = GLib.get_monotonic_time();
        const frame = this._frames.frame(index);
        showFrame(this._picture.get_content(), frame);
        if (this._frames.count === 1)
            return;

        // Making a frame takes time during the first loop; it counts as part
        // of the frame's delay.
        const spent = (GLib.get_monotonic_time() - started) / 1000;
        const wait = Math.max(1, Math.round(frame.delay - spent));
        this._frameTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, wait, () => {
            this._frameTimerId = null;
            try {
                this._showFrame((index + 1) % this._frames.count);
            } catch (e) {
                // Stay on the last good frame.
                logError(e, 'gnome-widgets: GIF playback stopped');
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _updateSlot() {
        const playing = this.isPlaying;
        this._picture.visible = playing;
        this._text.visible = !playing;
        this._badge.visible = !playing;

        // A covering GIF gets no slot colour: it would bleed at the corners.
        const color = playing && this._fit !== 'contain'
            ? 'transparent' : SLOT_COLOR[this._theme === 'dark' ? 'dark' : 'light'];
        const radius = GifWidget.slotRadius(this._cornerRadius);
        this._slot.set_style(`background-color: ${color}; border-radius: ${radius}px;`);
    }

    _updatePulse() {
        this._badge.remove_all_transitions();
        this._badge.opacity = 255;
        if (this.isPlaying || this._state !== 'loading' || !St.Settings.get().enable_animations)
            return;
        this._badge.opacity = PULSE_LOW_OPACITY;
        this._badge.ease({
            opacity: 255,
            duration: PULSE_HALF_MS,
            mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
            autoReverse: true,
            repeatCount: -1,
        });
    }

    // The badge's area is larger than the badge, to fit the alert dot that
    // hangs over its corner.
    _layoutStatus() {
        const { badge, badgeGap, title, sub, subGap } = SHAPES[this._shape];
        const [slotWidth, slotHeight] = GifWidget.slotSize(this._shape);
        const overhang = badge.alert / 2;

        let badgeX = STATUS_PADDING;
        let badgeY = (slotHeight - badge.height) / 2;
        if (this._shape === 'square') {
            const hasSub = statusText(this._state).square !== '';
            const total = badge.height + badgeGap + title[1] + (hasSub ? subGap + sub[1] : 0);
            badgeX = (slotWidth - badge.width) / 2;
            badgeY = (slotHeight - total) / 2;
        }

        this._badge.set_position(badgeX - overhang, badgeY - overhang);
        this._badge.set_size(badge.width + badge.alert, badge.height + badge.alert);
        this._badgeX = badgeX;
        this._badgeY = badgeY;
        this._badge.queue_repaint();
        this._text.queue_repaint();
    }

    // A widget that is switched off still gets repaints, for example when the
    // theme changes, but has no font to draw with. Switching it on calls
    // showStatus(), which draws it again.
    _repaintIfShown(area, repaint) {
        if (area.get_stage() !== null)
            repaint.call(this, area);
    }

    _repaintBadge(area) {
        const cr = area.get_context();
        const { width, height, radius, text, alert } = SHAPES[this._shape].badge;
        const { slotInk } = this._colors();
        const x = alert / 2;
        const y = alert / 2;
        const inset = BADGE_LINE_WIDTH / 2;

        cr.setSourceRGB(...slotInk);
        cr.setLineWidth(BADGE_LINE_WIDTH);
        if (this._state === 'empty')
            cr.setDash([2 * BADGE_LINE_WIDTH + 1, 2 * BADGE_LINE_WIDTH], 0);
        roundedRectPath(cr, x + inset, y + inset, width - 2 * inset, height - 2 * inset, radius - inset);
        cr.stroke();
        cr.setDash([], 0);

        this._drawCentered(cr, area, 'GIF', text, BADGE_LETTER_SPACING,
            x + width / 2, y + height / 2, slotInk);

        if (FAILED_STATES.includes(this._state)) {
            cr.setSourceRGB(...ALERT_COLOR);
            cr.arc(x + width, y, alert / 2, 0, 2 * Math.PI);
            cr.fill();
            this._drawCentered(cr, area, '!', ALERT_TEXT_SIZE, 0, x + width, y, WHITE);
        }
        cr.$dispose();
    }

    _repaintText(area) {
        const cr = area.get_context();
        const shape = SHAPES[this._shape];
        const { ink, slotInk } = this._colors();
        const [slotWidth, slotHeight] = GifWidget.slotSize(this._shape);
        const words = statusText(this._state);
        const centered = this._shape === 'square';

        const left = centered
            ? STATUS_PADDING : STATUS_PADDING + shape.badge.width + shape.badgeGap;
        const width = slotWidth - STATUS_PADDING - left;
        const title = this._layoutText(cr, area, words.title, shape.title[0], 0, width, centered);
        const sub = this._layoutText(cr, area, words[this._shape], shape.sub[0], 0, width, centered);

        let y;
        if (centered) {
            y = this._badgeY + shape.badge.height + shape.badgeGap;
        } else {
            const total = title.get_line_count() * shape.title[1] + shape.subGap +
                sub.get_line_count() * shape.sub[1];
            y = (slotHeight - total) / 2;
        }
        y = this._drawLines(cr, title, left, y, shape.title[1], ink);
        if (words[this._shape] !== '')
            this._drawLines(cr, sub, left, y + shape.subGap, shape.sub[1], slotInk);
        cr.$dispose();
    }

    _colors() {
        return COLOR[this._theme === 'dark' ? 'dark' : 'light'];
    }

    // `spacing` is letter spacing as a fraction of the text size.
    _layoutText(cr, area, text, size, spacing, width = null, centered = false) {
        // Forced in code because the CSS font-family cascade is unreliable here.
        const font = area.get_theme_node().get_font().copy();
        font.set_family(FONT_FAMILY);
        font.set_weight(Pango.Weight.BOLD);
        font.set_absolute_size(size * Pango.SCALE);

        const layout = PangoCairo.create_layout(cr);
        layout.set_font_description(font);
        layout.set_attributes(Pango.AttrList.from_string(
            `0 -1 letter-spacing ${Math.round(spacing * size * Pango.SCALE)}`));
        if (width !== null) {
            layout.set_width(width * Pango.SCALE);
            layout.set_alignment(centered ? Pango.Alignment.CENTER : Pango.Alignment.LEFT);
        }
        layout.set_text(text, -1);
        return layout;
    }

    _drawCentered(cr, area, text, size, spacing, centerX, centerY, color) {
        const layout = this._layoutText(cr, area, text, size, spacing);
        const [width, height] = layout.get_pixel_size();
        cr.setSourceRGB(...color);
        cr.moveTo(centerX - width / 2, centerY - height / 2);
        PangoCairo.show_layout(cr, layout);
    }

    // Draws each line in the middle of a row of the given height, as CSS
    // does, and returns where the next row starts.
    _drawLines(cr, layout, x, y, lineHeight, color) {
        const count = layout.get_line_count();
        const natural = layout.get_pixel_size()[1] / count;
        // Pango stacks lines at their natural height; this adds the rest.
        layout.set_spacing(Math.round((lineHeight - natural) * Pango.SCALE));
        cr.setSourceRGB(...color);
        cr.moveTo(x, y + (lineHeight - natural) / 2);
        PangoCairo.show_layout(cr, layout);
        return y + count * lineHeight;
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

    // Call showStatus() or play() afterwards: a playing GIF's frames were made
    // for the old shape.
    setShape(shape) {
        this._shape = shape;
        const [slotWidth, slotHeight] = GifWidget.slotSize(shape);
        this.actor.set_size(SHAPES[shape].width, HEIGHT);
        this._slot.set_size(slotWidth, slotHeight);
        this._text.set_size(slotWidth, slotHeight);
        this._layoutStatus();
    }

    // The corners of a playing GIF are part of its frames, so they only follow
    // once it is loaded again.
    setCornerRadius(px) {
        this._cornerRadius = px;
        this.actor.set_style(`border-radius: ${px}px;`);
        this._updateSlot();
    }

    setTheme(theme) {
        if (this._themeClass)
            this.actor.remove_style_class_name(this._themeClass);
        this._theme = theme;
        this._themeClass = theme === 'dark' ? 'gw-theme-dark' : 'gw-theme-light';
        this.actor.add_style_class_name(this._themeClass);
        this._updateSlot();
        this._badge.queue_repaint();
        this._text.queue_repaint();
    }

    destroy() {
        this.stop();
        this.actor.disconnect(this._pressId);
        this.actor.disconnect(this._motionId);
        this.actor.disconnect(this._releaseId);
        this.actor.destroy();
    }
});
