import St from 'gi://St';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

export class ClockWidget {
    constructor(cornerRadius, theme) {
        this._themeClass = null;

        this.actor = new St.Widget({
            style_class: 'gw-card',
            layout_manager: new St.BinLayout(),
        });

        this._label = new St.Label({ style_class: 'gw-clock-label' });
        this.actor.add_child(this._label);

        this.actor.add_effect_with_name('blur', new Shell.BlurEffect({
            brightness: 0.6,
            radius: 30,
            mode: Shell.BlurMode.BACKGROUND,
        }));

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);
        this._updateLabel();

        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._updateLabel();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _updateLabel() {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        this._label.set_text(`${hh}:${mm}:${ss}`);
    }

    setCornerRadius(px) {
        this.actor.set_style(`border-radius: ${px}px;`);
    }

    setTheme(theme) {
        if (this._themeClass)
            this.actor.remove_style_class_name(this._themeClass);
        this._themeClass = theme === 'dark' ? 'gw-theme-dark' : 'gw-theme-light';
        this.actor.add_style_class_name(this._themeClass);
    }

    destroy() {
        GLib.source_remove(this._timeoutId);
        this.actor.destroy();
    }
}
