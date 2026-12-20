import Clutter from 'gi://Clutter';
import Mtk from 'gi://Mtk';
import GObject from 'gi://GObject';
import { roundedRectRows } from '../lib/roundedRegion.js';

// Replaces the earlier shader-based RoundedCornerMaskEffect. That approach
// (a Clutter.ShaderEffect, which is a Clutter.OffscreenEffect) redirected
// painting into its own capture texture -- which correctly rounded the
// shape, but Shell.BlurEffect's BACKGROUND mode apparently needs to read the
// real, already-composited framebuffer (where sibling actors like the
// desktop background already painted) to sample "what's behind" correctly.
// Nested inside another effect's isolated offscreen texture, it had nothing
// real to read, and silently fell back to an unblurred passthrough -- a
// translucent tint with no actual blur, confirmed against a real native
// GNOME Shell blur (the desktop right-click menu) side by side.
//
// A plain Clutter.Effect (not an OffscreenEffect) avoids that: it pushes a
// GPU clip region before calling continue_paint() and pops it after, without
// ever redirecting to a separate texture. Blur still paints straight to the
// real target (correct sampling); it just physically cannot write outside
// the clip region, so the corner pixels are never touched by anything and
// show the real, unmodified desktop underneath.
export const RoundedClipEffect = GObject.registerClass(
class RoundedClipEffect extends Clutter.Effect {
    setGeometry(width, height, radius) {
        this._region = Mtk.Region.create();
        for (const row of roundedRectRows(width, height, radius))
            this._region.union_rectangle(new Mtk.Rectangle(row));
        this.queue_repaint();
    }

    vfunc_paint(node, paintContext, flags) {
        const framebuffer = paintContext.get_framebuffer();
        framebuffer.push_region_clip(this._region);
        this.get_actor().continue_paint(paintContext);
        framebuffer.pop_clip();
    }
});
