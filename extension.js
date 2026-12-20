import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { OverlayManager } from './ui/overlay.js';
import { ThemeWatcher } from './ui/theme.js';
import { ClockWidget } from './widgets/clock.js';

export default class GnomeWidgetsExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        const radius = this._settings.get_int('corner-radius');

        let x = this._settings.get_int('clock-x');
        let y = this._settings.get_int('clock-y');
        if (x < 0 || y < 0) {
            x = 40;
            y = 40;
        }

        this._overlay = new OverlayManager();
        this._clock = new ClockWidget(radius, 'light');
        this._theme = new ThemeWatcher(theme => this._clock.setTheme(theme));

        this._overlay.addWidget(this._clock.actor, x, y);

        this._positionChangedId = this._clock.connect('position-changed', (_clock, px, py) => {
            this._settings.set_int('clock-x', px);
            this._settings.set_int('clock-y', py);
        });

        this._radiusChangedId = this._settings.connect('changed::corner-radius', () => {
            this._clock.setCornerRadius(this._settings.get_int('corner-radius'));
        });
    }

    disable() {
        this._settings.disconnect(this._radiusChangedId);
        this._radiusChangedId = null;
        this._clock.disconnect(this._positionChangedId);
        this._positionChangedId = null;

        this._theme.destroy();
        this._clock.destroy();
        this._overlay.destroy();

        this._theme = null;
        this._clock = null;
        this._overlay = null;
        this._settings = null;
    }
}
