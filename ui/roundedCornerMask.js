import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';

// Shell.BlurEffect's BACKGROUND mode samples a full rectangle regardless of
// the actor's CSS border-radius, so a blurred card's corners render sharp
// (confirmed: Shell.BlurEffect exposes no rounding/clip property at all).
// This appends a rounded-rect alpha mask as a second effect on the same
// actor. Pattern confirmed against this machine's installed
// rounded-window-corners@ztrahmet.github.io extension, which solves the
// identical problem for window frames the same way: a GNOME 51
// Clutter.ShaderEffect fragment snippet (GNOME 51 replaced the older
// Shell.GLSLEffect with this).
const DECLARATIONS = `
uniform float gw_width;
uniform float gw_height;
uniform float gw_radius;

float gw_sd_round_rect(vec2 p, vec2 half_size, float r) {
    vec2 q = abs(p) - half_size + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
`;

const CODE = `
if (gw_radius > 0.0) {
    vec2 size = vec2(gw_width, gw_height);
    vec2 p = cogl_tex_coord0_in.xy * size - size * 0.5;
    float d = gw_sd_round_rect(p, size * 0.5, gw_radius);
    cogl_color_out *= clamp(0.5 - d, 0.0, 1.0);
}
`;

export const RoundedCornerMaskEffect = GObject.registerClass(
class RoundedCornerMaskEffect extends Clutter.ShaderEffect {
    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, DECLARATIONS, CODE);
    }

    setGeometry(width, height, radius) {
        // Temporary diagnostic: the first live test of this effect still
        // showed sharp corners with no shader-compile error in the journal,
        // so this confirms (via `journalctl --user | grep gw-corner-mask`)
        // whether the effect is even being driven with the values we expect,
        // narrowing a silent logic bug from a compile failure.
        console.log(`gw-corner-mask: setGeometry(${width}, ${height}, ${radius})`);
        this.set_uniform_float('gw_width', 1, [width]);
        this.set_uniform_float('gw_height', 1, [height]);
        this.set_uniform_float('gw_radius', 1, [radius]);
        this.queue_repaint();
    }
});
