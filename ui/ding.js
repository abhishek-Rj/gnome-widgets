import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

// Spike finding (GNOME Shell 51.2, ding@rastersoft.com v106, read directly
// from its installed source): DING does NOT store per-icon positions in
// GSettings — its schema (org.gnome.shell.extensions.ding) only holds
// display-wide prefs (icon-size, show-home, ...). Each icon's position is
// stored as a GVFS file metadata attribute on the file itself, in
// ~/Desktop: 'metadata::nautilus-icon-position2' (preferred) falling back
// to 'metadata::nautilus-icon-position', each a "x,y" string. Icon pixel
// dimensions come from the icon-size setting, mapped via DING's own
// ICON_WIDTH/ICON_HEIGHT tables (app/enums.js).

const ICON_WIDTH = { tiny: 70, small: 90, standard: 120, large: 130 };
const ICON_HEIGHT = { tiny: 80, small: 90, standard: 106, large: 138 };

export function getOccupiedRects() {
    try {
        const schemaSource = Gio.SettingsSchemaSource.get_default();
        if (!schemaSource || !schemaSource.lookup('org.gnome.shell.extensions.ding', true))
            return [];

        const dingSettings = new Gio.Settings({ schema_id: 'org.gnome.shell.extensions.ding' });
        const sizeNick = dingSettings.get_string('icon-size');
        const width = ICON_WIDTH[sizeNick] ?? ICON_WIDTH.standard;
        const height = ICON_HEIGHT[sizeNick] ?? ICON_HEIGHT.standard;

        const desktopPath = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DESKTOP);
        if (!desktopPath)
            return [];

        const dir = Gio.File.new_for_path(desktopPath);
        const enumerator = dir.enumerate_children(
            'metadata::nautilus-icon-position,metadata::nautilus-icon-position2',
            Gio.FileQueryInfoFlags.NONE, null);

        const rects = [];
        let info;
        while ((info = enumerator.next_file(null)) !== null) {
            const coords = _readCoordinates(info);
            if (coords)
                rects.push({ x: coords[0], y: coords[1], width, height });
        }

        return rects;
    } catch (e) {
        return [];
    }
}

function _readCoordinates(info) {
    const raw = info.get_attribute_as_string('metadata::nautilus-icon-position2') ||
        info.get_attribute_as_string('metadata::nautilus-icon-position');
    if (!raw)
        return null;

    const parts = raw.split(',');
    if (parts.length < 2)
        return null;

    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (Number.isNaN(x) || Number.isNaN(y))
        return null;

    return [x, y];
}
