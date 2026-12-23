import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'load_contents_async', 'load_contents_finish');

// The text of the record GNOME Shell keeps for its own screen time limits
// (js/misc/timeLimitsManager.js). It is GNOME's private file: only ever read
// it. A missing file just means nothing has been recorded yet.
export async function readHistory(cancellable) {
    const file = Gio.File.new_for_path(GLib.build_filenamev(
        [GLib.get_user_data_dir(), 'gnome-shell', 'session-active-history.json']));
    try {
        const [contents] = await file.load_contents_async(cancellable);
        return new TextDecoder('utf-8').decode(contents);
    } catch (e) {
        if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            return '[]';
        throw e;
    }
}
