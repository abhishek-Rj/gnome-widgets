import Gio from 'gi://Gio';
import { resolveColorScheme } from '../lib/theme.js';

export class ThemeWatcher {
    constructor(onChange) {
        this._onChange = onChange;
        this._settings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
        this._signalId = this._settings.connect('changed::color-scheme', () => {
            this._onChange(resolveColorScheme(this._settings.get_string('color-scheme')));
        });
        this._onChange(resolveColorScheme(this._settings.get_string('color-scheme')));
    }

    destroy() {
        this._settings.disconnect(this._signalId);
    }
}
