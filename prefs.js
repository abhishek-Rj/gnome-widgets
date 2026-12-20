import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class GnomeWidgetsPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage();
        window.add(page);

        const widgetsGroup = new Adw.PreferencesGroup({ title: 'Widgets' });
        page.add(widgetsGroup);

        const clockRow = new Adw.SwitchRow({ title: 'Clock' });
        widgetsGroup.add(clockRow);
        settings.bind('clock-enabled', clockRow, 'active', Gio.SettingsBindFlags.DEFAULT);

        const appearanceGroup = new Adw.PreferencesGroup({ title: 'Appearance' });
        page.add(appearanceGroup);

        const radiusAdjustment = new Gtk.Adjustment({
            lower: 0,
            upper: 40,
            step_increment: 1,
        });
        const radiusRow = new Adw.SpinRow({
            title: 'Corner Radius',
            adjustment: radiusAdjustment,
        });
        appearanceGroup.add(radiusRow);
        settings.bind('corner-radius', radiusRow, 'value', Gio.SettingsBindFlags.DEFAULT);
    }
}
