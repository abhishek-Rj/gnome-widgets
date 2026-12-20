import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { OverlayManager } from './ui/overlay.js';
import { ThemeWatcher } from './ui/theme.js';
import { ClockWidget } from './widgets/clock.js';
import { GithubGraphWidget } from './widgets/githubGraph.js';
import { fetchContributionsHtml, loadCache, saveCache } from './ui/githubFetch.js';
import { parseContributionsHtml, selectWindow, computeLevels, layoutGrid } from './lib/githubContributions.js';

const GITHUB_DEBOUNCE_MS = 800;
const GITHUB_REFRESH_INTERVAL_SECONDS = 30 * 60;
const GITHUB_DEFAULT_X = 40;
const GITHUB_DEFAULT_Y = 228;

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

        let githubX = this._settings.get_int('github-x');
        let githubY = this._settings.get_int('github-y');
        if (githubX < 0 || githubY < 0) {
            githubX = GITHUB_DEFAULT_X;
            githubY = GITHUB_DEFAULT_Y;
        }

        this._overlay = new OverlayManager();
        this._clock = new ClockWidget(radius, 'light');
        this._github = new GithubGraphWidget(radius, 'light');
        this._theme = new ThemeWatcher(theme => {
            this._clock.setTheme(theme);
            this._github.setTheme(theme);
        });

        this._clockVisible = this._settings.get_boolean('clock-enabled');
        if (this._clockVisible)
            this._overlay.addWidget(this._clock.actor, x, y);

        this._githubVisible = this._settings.get_boolean('github-enabled');
        if (this._githubVisible)
            this._overlay.addWidget(this._github.actor, githubX, githubY);

        this._positionChangedId = this._clock.connect('position-changed', (_clock, px, py) => {
            this._settings.set_int('clock-x', px);
            this._settings.set_int('clock-y', py);
        });

        this._githubPositionChangedId = this._github.connect('position-changed', (_github, px, py) => {
            this._settings.set_int('github-x', px);
            this._settings.set_int('github-y', py);
        });

        this._radiusChangedId = this._settings.connect('changed::corner-radius', () => {
            const newRadius = this._settings.get_int('corner-radius');
            this._clock.setCornerRadius(newRadius);
            this._github.setCornerRadius(newRadius);
        });

        this._enabledChangedId = this._settings.connect('changed::clock-enabled', () => {
            const enabled = this._settings.get_boolean('clock-enabled');
            if (enabled === this._clockVisible)
                return;

            this._clockVisible = enabled;
            if (enabled) {
                const px = this._settings.get_int('clock-x');
                const py = this._settings.get_int('clock-y');
                this._overlay.addWidget(this._clock.actor, px < 0 ? 40 : px, py < 0 ? 40 : py);
            } else {
                this._overlay.removeWidget(this._clock.actor);
            }
        });

        this._githubEnabledChangedId = this._settings.connect('changed::github-enabled', () => {
            const enabled = this._settings.get_boolean('github-enabled');
            if (enabled === this._githubVisible)
                return;

            this._githubVisible = enabled;
            if (enabled) {
                const px = this._settings.get_int('github-x');
                const py = this._settings.get_int('github-y');
                this._overlay.addWidget(this._github.actor,
                    px < 0 ? GITHUB_DEFAULT_X : px, py < 0 ? GITHUB_DEFAULT_Y : py);
            } else {
                this._overlay.removeWidget(this._github.actor);
            }
        });

        // Render whatever's cached immediately, before any network round-trip.
        const initialUsername = this._settings.get_string('github-username');
        if (initialUsername) {
            const cached = loadCache(initialUsername);
            if (cached)
                this._renderGithubGrid(cached.days);
        }

        this._githubDebounceId = null;
        this._githubUsernameChangedId = this._settings.connect('changed::github-username', () => {
            if (this._githubDebounceId)
                GLib.source_remove(this._githubDebounceId);

            this._githubDebounceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, GITHUB_DEBOUNCE_MS, () => {
                this._githubDebounceId = null;
                this._refreshGithub();
                return GLib.SOURCE_REMOVE;
            });
        });

        this._githubRefreshNonceChangedId = this._settings.connect('changed::github-refresh-nonce', () => {
            this._refreshGithub();
        });

        this._githubRefreshTimerId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT, GITHUB_REFRESH_INTERVAL_SECONDS, () => {
                this._refreshGithub();
                return GLib.SOURCE_CONTINUE;
            });

        // Kick off a fetch immediately too -- a username already configured
        // from a previous session shouldn't have to wait up to 30 minutes,
        // or for the user to retype their username, before the real graph
        // replaces whatever's cached (or the empty grid, if there's no
        // cache yet either).
        this._refreshGithub();
    }

    _renderGithubGrid(days) {
        const today = GLib.DateTime.new_now_local().format('%Y-%m-%d');
        const grid = layoutGrid(computeLevels(selectWindow(days, today)), today);
        this._github.setGrid(grid);
    }

    async _refreshGithub() {
        const username = this._settings.get_string('github-username');
        if (!username)
            return;

        if (this._githubCancellable)
            this._githubCancellable.cancel();
        this._githubCancellable = new Gio.Cancellable();

        try {
            const html = await fetchContributionsHtml(username, this._githubCancellable);
            const days = parseContributionsHtml(html);
            saveCache(username, days);
            this._renderGithubGrid(days);
        } catch (e) {
            // Network failure, bad username, or a cancelled request --
            // leave whatever's already rendered (cache or empty grid)
            // alone rather than clearing it.
        }
    }

    disable() {
        this._settings.disconnect(this._radiusChangedId);
        this._radiusChangedId = null;
        this._settings.disconnect(this._enabledChangedId);
        this._enabledChangedId = null;
        this._settings.disconnect(this._githubEnabledChangedId);
        this._githubEnabledChangedId = null;
        this._settings.disconnect(this._githubUsernameChangedId);
        this._githubUsernameChangedId = null;
        this._settings.disconnect(this._githubRefreshNonceChangedId);
        this._githubRefreshNonceChangedId = null;

        this._clock.disconnect(this._positionChangedId);
        this._positionChangedId = null;
        this._github.disconnect(this._githubPositionChangedId);
        this._githubPositionChangedId = null;

        if (this._githubDebounceId) {
            GLib.source_remove(this._githubDebounceId);
            this._githubDebounceId = null;
        }
        GLib.source_remove(this._githubRefreshTimerId);
        this._githubRefreshTimerId = null;

        if (this._githubCancellable) {
            this._githubCancellable.cancel();
            this._githubCancellable = null;
        }

        this._theme.destroy();
        this._clock.destroy();
        this._github.destroy();
        this._overlay.destroy();

        this._theme = null;
        this._clock = null;
        this._github = null;
        this._overlay = null;
        this._settings = null;
        this._clockVisible = null;
        this._githubVisible = null;
    }
}
