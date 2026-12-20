import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup';
import { cacheFileName } from '../lib/githubCache.js';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');

// GitHub's public contributions page is meant for browser requests; the
// live test done while designing this widget used a browser-like
// User-Agent (curl -A "Mozilla/5.0") and that worked -- omitting it was
// never tried, so don't treat it as optional here.
export async function fetchContributionsHtml(username, cancellable) {
    const session = new Soup.Session();
    session.set_user_agent('Mozilla/5.0');

    const message = Soup.Message.new(
        'GET', `https://github.com/users/${encodeURIComponent(username)}/contributions`);

    const bytes = await session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
    const status = message.get_status();
    if (status < 200 || status >= 300)
        throw new Error(`GitHub returned status ${status} for ${username}`);

    return new TextDecoder('utf-8').decode(bytes.get_data());
}

function cacheFilePath(username) {
    return GLib.build_filenamev([GLib.get_user_cache_dir(), 'gnome-widgets', cacheFileName(username)]);
}

export function loadCache(username) {
    try {
        const file = Gio.File.new_for_path(cacheFilePath(username));
        const [, contents] = file.load_contents(null);
        return JSON.parse(new TextDecoder('utf-8').decode(contents));
    } catch (e) {
        return null;
    }
}

export function saveCache(username, days) {
    const dir = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_cache_dir(), 'gnome-widgets']));
    try {
        dir.make_directory_with_parents(null);
    } catch (e) {
        // Already exists -- fine.
    }

    const file = Gio.File.new_for_path(cacheFilePath(username));
    const data = JSON.stringify({ fetchedAt: Date.now(), days });
    file.replace_contents(data, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
}
