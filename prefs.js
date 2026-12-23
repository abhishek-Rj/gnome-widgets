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

        const githubRow = new Adw.SwitchRow({ title: 'GitHub' });
        widgetsGroup.add(githubRow);
        settings.bind('github-enabled', githubRow, 'active', Gio.SettingsBindFlags.DEFAULT);

        const photoRow = new Adw.SwitchRow({ title: 'Photo booth' });
        widgetsGroup.add(photoRow);
        settings.bind('photo-enabled', photoRow, 'active', Gio.SettingsBindFlags.DEFAULT);

        const calendarRow = new Adw.SwitchRow({ title: 'Calendar' });
        widgetsGroup.add(calendarRow);
        settings.bind('calendar-enabled', calendarRow, 'active', Gio.SettingsBindFlags.DEFAULT);

        const screenTimeRow = new Adw.SwitchRow({ title: 'Screen time' });
        widgetsGroup.add(screenTimeRow);
        settings.bind('screentime-enabled', screenTimeRow, 'active', Gio.SettingsBindFlags.DEFAULT);

        const githubGroup = new Adw.PreferencesGroup({ title: 'GitHub' });
        page.add(githubGroup);

        const usernameRow = new Adw.EntryRow({ title: 'Username' });
        githubGroup.add(usernameRow);
        settings.bind('github-username', usernameRow, 'text', Gio.SettingsBindFlags.DEFAULT);

        const refreshRow = new Adw.ActionRow({ title: 'Refresh now' });
        const refreshButton = new Gtk.Button({ label: 'Refresh now', valign: Gtk.Align.CENTER });
        refreshButton.connect('clicked', () => {
            settings.set_int('github-refresh-nonce', settings.get_int('github-refresh-nonce') + 1);
        });
        refreshRow.add_suffix(refreshButton);
        githubGroup.add(refreshRow);

        const photoGroup = new Adw.PreferencesGroup({ title: 'Photo booth' });
        page.add(photoGroup);

        const intervalAdjustment = new Gtk.Adjustment({
            lower: 5,
            upper: 3600,
            step_increment: 5,
        });
        const intervalRow = new Adw.SpinRow({
            title: 'Change photo every (seconds)',
            adjustment: intervalAdjustment,
        });
        photoGroup.add(intervalRow);
        settings.bind('photo-rotation-interval', intervalRow, 'value', Gio.SettingsBindFlags.DEFAULT);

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
