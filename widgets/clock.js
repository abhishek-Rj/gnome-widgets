import St from 'gi://St';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Cairo from 'gi://cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import { formatClockTime, clockDigitFontSize } from '../lib/clockFormat.js';
import { computeClockTicks } from '../lib/clockTicks.js';
import { RoundedCornerMaskEffect } from '../ui/roundedCornerMask.js';

const DRAG_THRESHOLD_PX = 6;
const CARD_SIZE = 168;

// The clear span between the left/right tick rings, per clock-ticks.json
// (inner tick ends run from x=13 to x=155). A couple of px of slack keeps
// digits off the ticks even with a wider fallback font than Barlow Condensed.
const SAFE_TEXT_WIDTH = 138;
const MIN_DIGIT_SIZE = 32;
const DIGIT_SIZE_STEP = 2;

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
            // The CSS box-shadow's blur paints outside the actor's own
            // 168x168 box, expanding its paint volume -- the round-mask
            // shader below assumes the captured texture is exactly 168x168,
            // so that overflow showed up as a faint square remnant at each
            // corner instead of being clipped to the rounded shape. Clipping
            // to the allocation keeps everything (shadow included) strictly
            // inside the box this widget actually claims.
            clip_to_allocation: true,
        });

        // One drawing surface for both the tick ring and the digits: drawing
        // the digits ourselves (instead of an St.Label) gives reliable,
        // synchronous Pango measurement so the auto-fit loop below can never
        // see stale metrics -- the overlap the design review found came from
        // trusting St.Label's CSS-driven font size at paint time.
        this._face = new St.DrawingArea({ style_class: 'gw-clock-label', x_expand: true, y_expand: true });
        this._face.connect('repaint', area => this._repaint(area));
        this.actor.add_child(this._face);

        // Effects run in the order they're added, and each one's own
        // continue_paint() is what invokes the next -- so the mask has to be
        // added FIRST. Clutter.ShaderEffect is a Clutter.OffscreenEffect: its
        // continue_paint() redirects painting into its own texture before
        // handing off, so adding it first means blur's rectangular render
        // (which otherwise paints straight to the pre-existing target) lands
        // inside that texture too, where the rounding shader can clip it.
        // Blur added first (the original order) let it paint unclipped
        // before the mask ever got a chance to redirect anything, which
        // showed up as a flat, sharp-edged square peeking out at each
        // corner, underneath the correctly-rounded card content on top.
        this._cornerMask = new RoundedCornerMaskEffect();
        this.actor.add_effect_with_name('round-mask', this._cornerMask);

        this.actor.add_effect_with_name('blur', new Shell.BlurEffect({
            brightness: 0.6,
            radius: 30,
            mode: Shell.BlurMode.BACKGROUND,
        }));

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);
        this._scheduleTick();

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    _scheduleTick() {
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._face.queue_repaint();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _repaint(area) {
        const cr = area.get_context();
        const [width, height] = area.get_surface_size();
        const now = new Date();

        this._drawTicks(cr, now);
        this._drawDigits(cr, area, width, height, now);

        cr.$dispose();
    }

    _drawTicks(cr, now) {
        const colors = TICK_COLOR[this._theme === 'dark' ? 'dark' : 'light'];
        const elapsedSeconds = now.getSeconds();
        cr.setLineCap(Cairo.LineCap.ROUND);

        for (let i = 0; i < this._ticks.length; i++) {
            const tick = this._ticks[i];
            const elapsed = i < elapsedSeconds;
            const [r, g, b, a] = elapsed ? colors.on : colors.off;
            cr.setLineWidth(elapsed ? 2.25 : 1.5);
            cr.setSourceRGBA(r, g, b, a);
            cr.moveTo(tick.x1, tick.y1);
            cr.lineTo(tick.x2, tick.y2);
            cr.stroke();
        }
    }

    _drawDigits(cr, area, width, height, now) {
        const text = formatClockTime(now);
        // CSS font-family on .gw-clock-label did not reliably come through
        // get_theme_node().get_font() (confirmed live: digits kept rendering
        // in the system sans fallback even with Barlow Condensed Bold
        // installed well before the test), so the family/weight the user
        // explicitly asked for -- this exact bundled file, bold only -- is
        // forced here instead of trusted to the CSS cascade. Size still
        // comes from the theme node's base font, copied per iteration below.
        const baseFont = area.get_theme_node().get_font().copy();
        baseFont.set_family('Barlow Condensed');
        baseFont.set_weight(Pango.Weight.BOLD);
        const color = area.get_theme_node().get_foreground_color();

        let size = clockDigitFontSize(now);
        let layout, textWidth, textHeight;
        for (;;) {
            const font = baseFont.copy();
            font.set_absolute_size(size * Pango.SCALE);
            layout = PangoCairo.create_layout(cr);
            layout.set_font_description(font);
            layout.set_text(text, -1);
            [textWidth, textHeight] = layout.get_pixel_size();
            if (textWidth <= SAFE_TEXT_WIDTH || size <= MIN_DIGIT_SIZE)
                break;
            size -= DIGIT_SIZE_STEP;
        }

        cr.setSourceRGBA(color.red / 255, color.green / 255, color.blue / 255, color.alpha / 255);
        cr.moveTo(Math.round((width - textWidth) / 2), Math.round((height - textHeight) / 2));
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
        this._cornerMask.setGeometry(CARD_SIZE, CARD_SIZE, px);
        // The tick ring's own corner curvature has to track the live radius
        // too, or it visibly mismatches the card's actual rounded corner.
        this._ticks = computeClockTicks(px);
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
