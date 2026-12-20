import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { isImageFile } from '../lib/photoRotation.js';

export function listPhotoFiles() {
    try {
        const folderPath = GLib.build_filenamev([GLib.get_home_dir(), 'Pictures', 'gallery']);
        const dir = Gio.File.new_for_path(folderPath);
        const enumerator = dir.enumerate_children(
            'standard::name,standard::type,time::modified', Gio.FileQueryInfoFlags.NONE, null);

        const results = [];
        let info;
        while ((info = enumerator.next_file(null)) !== null) {
            if (info.get_file_type() !== Gio.FileType.REGULAR)
                continue;
            const name = info.get_name();
            if (!isImageFile(name))
                continue;
            results.push({
                path: GLib.build_filenamev([folderPath, name]),
                mtimeSeconds: info.get_attribute_uint64('time::modified'),
            });
        }

        return results;
    } catch (e) {
        return [];
    }
}
