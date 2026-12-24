import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { normalizePath } from './lib/gif.js';

const GIF_SHAPES = [['square', 'Square'], ['wide', 'Wide']];
const GIF_FITS = [['cover', 'Fill the widget'], ['contain', 'Show the whole GIF']];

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

        const gifRow = new Adw.SwitchRow({ title: 'GIF' });
        widgetsGroup.add(gifRow);
        settings.bind('gif-enabled', gifRow, 'active', Gio.SettingsBindFlags.DEFAULT);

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

        page.add(this._createGifGroup(window, settings));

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

        const blurRow = new Adw.SwitchRow({
            title: 'Blur',
            subtitle: 'Needs the Blur my Shell extension. Without it, cards are solid.',
        });
        appearanceGroup.add(blurRow);
        settings.bind('blur-enabled', blurRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    }

    _createGifGroup(window, settings) {
        const group = new Adw.PreferencesGroup({ title: 'GIF' });

        // Applied with Enter or the check mark, not on every key press: each
        // half-typed location would make the widget report a missing file.
        const locationRow = new Adw.EntryRow({
            title: 'File location',
            text: settings.get_string('gif-path'),
            show_apply_button: true,
        });
        locationRow.connect('apply', () => {
            settings.set_string('gif-path', locationRow.text.trim());
        });
        const pathChangedId = settings.connect('changed::gif-path', () => {
            const path = settings.get_string('gif-path');
            if (locationRow.text !== path)
                locationRow.text = path;
        });
        window.connect('close-request', () => {
            settings.disconnect(pathChangedId);
            return false;
        });

        const browseButton = new Gtk.Button({ label: 'Browse', valign: Gtk.Align.CENTER });
        browseButton.connect('clicked', () => this._chooseGif(window, settings));
        locationRow.add_suffix(browseButton);
        group.add(locationRow);

        group.add(this._createChoiceRow(settings, 'gif-shape', 'Shape', GIF_SHAPES));
        group.add(this._createChoiceRow(settings, 'gif-fit', 'Fit', GIF_FITS));

        const reloadRow = new Adw.ActionRow({
            title: 'Reload',
            subtitle: 'Use this after changing the file itself',
        });
        const reloadButton = new Gtk.Button({ label: 'Reload', valign: Gtk.Align.CENTER });
        reloadButton.connect('clicked', () => {
            settings.set_int('gif-reload-nonce', settings.get_int('gif-reload-nonce') + 1);
        });
        reloadRow.add_suffix(reloadButton);
        group.add(reloadRow);

        return group;
    }

    // `choices` is a list of [settings value, label].
    _createChoiceRow(settings, key, title, choices) {
        const row = new Adw.ComboRow({
            title,
            model: Gtk.StringList.new(choices.map(([, label]) => label)),
            selected: choices.findIndex(([value]) => value === settings.get_string(key)),
        });
        row.connect('notify::selected', () => {
            settings.set_string(key, choices[row.selected][0]);
        });
        return row;
    }

    _chooseGif(window, settings) {
        const filter = new Gtk.FileFilter({ name: 'GIF files' });
        filter.add_mime_type('image/gif');
        const filters = new Gio.ListStore({ item_type: Gtk.FileFilter });
        filters.append(filter);

        const dialog = new Gtk.FileDialog({ title: 'Choose a GIF', filters });
        const current = normalizePath(settings.get_string('gif-path'), GLib.get_home_dir());
        if (current !== '')
            dialog.set_initial_file(Gio.File.new_for_path(current));

        dialog.open(window, null, (_dialog, result) => {
            try {
                const path = dialog.open_finish(result).get_path();
                if (path !== null)
                    settings.set_string('gif-path', path);
            } catch (e) {
                // Closing the dialog without choosing also ends up here.
                if (!e.matches(Gtk.DialogError, Gtk.DialogError.DISMISSED))
                    logError(e, 'gnome-widgets: choosing a GIF failed');
            }
        });
    }
}
