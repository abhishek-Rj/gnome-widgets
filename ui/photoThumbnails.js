import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf';
import { photoThumbnailFileName } from '../lib/photoRotation.js';

const THUMB_LONG_EDGE = 320;

function cacheDir() {
    return GLib.build_filenamev([GLib.get_user_cache_dir(), 'gnome-widgets', 'photo-thumbs']);
}

// Returns the cached thumbnail's own file path, not a decoded pixbuf -- the
// widget points an St `background-image: url(...)` at it directly, so a
// cache hit never needs to decode anything at all, not even the small
// cached PNG.
export function getThumbnail(path, mtimeSeconds) {
    try {
        const cachePath = GLib.build_filenamev([cacheDir(), photoThumbnailFileName(path, mtimeSeconds)]);

        if (GLib.file_test(cachePath, GLib.FileTest.EXISTS))
            return cachePath;

        const pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(path, THUMB_LONG_EDGE, THUMB_LONG_EDGE, true);

        const dir = Gio.File.new_for_path(cacheDir());
        try {
            dir.make_directory_with_parents(null);
        } catch (e) {
            // Already exists -- fine.
        }
        pixbuf.savev(cachePath, 'png', [], []);

        return cachePath;
    } catch (e) {
        return null;
    }
}
