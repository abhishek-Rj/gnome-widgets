import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { OverlayManager } from './ui/overlay.js';
import { ThemeWatcher } from './ui/theme.js';
import { ClockWidget } from './widgets/clock.js';
import { GithubGraphWidget } from './widgets/githubGraph.js';
import { PhotoBoothWidget } from './widgets/photoBooth.js';
import { CalendarWidget } from './widgets/calendar.js';
import { ScreenTimeWidget } from './widgets/screenTime.js';
import { GifWidget } from './widgets/gif.js';
import { fetchContributionsHtml, loadCache, saveCache } from './ui/githubFetch.js';
import {
    parseContributionsHtml, selectWindow, computeLevels, layoutGrid, resolveRenderDays,
} from './lib/githubContributions.js';
import { listPhotoFiles } from './ui/photoLibrary.js';
import { getThumbnail } from './ui/photoThumbnails.js';
import { pickNextPhoto, excludeFailed } from './lib/photoRotation.js';
import { readHistory } from './ui/screenTimeHistory.js';
import { parseTransitions, weekHours } from './lib/screenTime.js';
import { loadGif, GifError } from './ui/gifFrames.js';
import { normalizePath } from './lib/gif.js';

const GITHUB_DEBOUNCE_MS = 800;
const GITHUB_REFRESH_INTERVAL_SECONDS = 30 * 60;
const GITHUB_DEFAULT_X = 40;
const GITHUB_DEFAULT_Y = 228;
const PHOTO_DEFAULT_X = 224;
const PHOTO_DEFAULT_Y = 40;
const CALENDAR_DEFAULT_X = 40;
const CALENDAR_DEFAULT_Y = 412;
const SCREENTIME_DEFAULT_X = 224;
const SCREENTIME_DEFAULT_Y = 412;
const SCREENTIME_REFRESH_INTERVAL_SECONDS = 60;
const GIF_DEFAULT_X = 408;
const GIF_DEFAULT_Y = 40;
const GIF_RADIUS_DELAY_MS = 300;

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

        let photoX = this._settings.get_int('photo-x');
        let photoY = this._settings.get_int('photo-y');
        if (photoX < 0 || photoY < 0) {
            photoX = PHOTO_DEFAULT_X;
            photoY = PHOTO_DEFAULT_Y;
        }

        let calendarX = this._settings.get_int('calendar-x');
        let calendarY = this._settings.get_int('calendar-y');
        if (calendarX < 0 || calendarY < 0) {
            calendarX = CALENDAR_DEFAULT_X;
            calendarY = CALENDAR_DEFAULT_Y;
        }

        let screenTimeX = this._settings.get_int('screentime-x');
        let screenTimeY = this._settings.get_int('screentime-y');
        if (screenTimeX < 0 || screenTimeY < 0) {
            screenTimeX = SCREENTIME_DEFAULT_X;
            screenTimeY = SCREENTIME_DEFAULT_Y;
        }

        let gifX = this._settings.get_int('gif-x');
        let gifY = this._settings.get_int('gif-y');
        if (gifX < 0 || gifY < 0) {
            gifX = GIF_DEFAULT_X;
            gifY = GIF_DEFAULT_Y;
        }

        this._overlay = new OverlayManager();
        this._clock = new ClockWidget(radius, 'light');
        this._github = new GithubGraphWidget(radius, 'light');
        this._photo = new PhotoBoothWidget(radius, 'light');
        this._calendar = new CalendarWidget(radius, 'light');
        this._screenTime = new ScreenTimeWidget(radius, 'light');
        this._gif = new GifWidget(radius, 'light', this._settings.get_string('gif-shape'));
        this._currentPhotoPath = null;
        this._failedPhotoKeys = new Set();
        this._theme = new ThemeWatcher(theme => {
            this._clock.setTheme(theme);
            this._github.setTheme(theme);
            this._photo.setTheme(theme);
            this._calendar.setTheme(theme);
            this._screenTime.setTheme(theme);
            this._gif.setTheme(theme);
        });

        this._clockVisible = this._settings.get_boolean('clock-enabled');
        if (this._clockVisible)
            this._overlay.addWidget(this._clock.actor, x, y);

        this._githubVisible = this._settings.get_boolean('github-enabled');
        if (this._githubVisible)
            this._overlay.addWidget(this._github.actor, githubX, githubY);

        this._photoVisible = this._settings.get_boolean('photo-enabled');
        if (this._photoVisible)
            this._overlay.addWidget(this._photo.actor, photoX, photoY);

        this._calendarVisible = this._settings.get_boolean('calendar-enabled');
        if (this._calendarVisible)
            this._overlay.addWidget(this._calendar.actor, calendarX, calendarY);

        this._screenTimeVisible = this._settings.get_boolean('screentime-enabled');
        if (this._screenTimeVisible)
            this._overlay.addWidget(this._screenTime.actor, screenTimeX, screenTimeY);

        this._gifVisible = this._settings.get_boolean('gif-enabled');
        if (this._gifVisible)
            this._overlay.addWidget(this._gif.actor, gifX, gifY);

        this._applyBlur();
        this._blurChangedId = this._settings.connect('changed::blur-enabled', () => this._applyBlur());

        this._positionChangedId = this._clock.connect('position-changed', (_clock, px, py) => {
            this._settings.set_int('clock-x', px);
            this._settings.set_int('clock-y', py);
        });

        this._githubPositionChangedId = this._github.connect('position-changed', (_github, px, py) => {
            this._settings.set_int('github-x', px);
            this._settings.set_int('github-y', py);
        });

        this._photoPositionChangedId = this._photo.connect('position-changed', (_photo, px, py) => {
            this._settings.set_int('photo-x', px);
            this._settings.set_int('photo-y', py);
        });

        this._calendarPositionChangedId = this._calendar.connect('position-changed', (_calendar, px, py) => {
            this._settings.set_int('calendar-x', px);
            this._settings.set_int('calendar-y', py);
        });

        this._screenTimePositionChangedId = this._screenTime.connect('position-changed', (_screenTime, px, py) => {
            this._settings.set_int('screentime-x', px);
            this._settings.set_int('screentime-y', py);
        });

        this._gifPositionChangedId = this._gif.connect('position-changed', (_gif, px, py) => {
            this._settings.set_int('gif-x', px);
            this._settings.set_int('gif-y', py);
        });

        this._radiusChangedId = this._settings.connect('changed::corner-radius', () => {
            const newRadius = this._settings.get_int('corner-radius');
            this._clock.setCornerRadius(newRadius);
            this._github.setCornerRadius(newRadius);
            this._photo.setCornerRadius(newRadius);
            this._calendar.setCornerRadius(newRadius);
            this._screenTime.setCornerRadius(newRadius);
            this._gif.setCornerRadius(newRadius);
            this._queueGifReload();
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

        this._photoEnabledChangedId = this._settings.connect('changed::photo-enabled', () => {
            const enabled = this._settings.get_boolean('photo-enabled');
            if (enabled === this._photoVisible)
                return;

            this._photoVisible = enabled;
            if (enabled) {
                const px = this._settings.get_int('photo-x');
                const py = this._settings.get_int('photo-y');
                this._overlay.addWidget(this._photo.actor,
                    px < 0 ? PHOTO_DEFAULT_X : px, py < 0 ? PHOTO_DEFAULT_Y : py);
                // Render right away rather than waiting a full interval for
                // the next tick -- same reasoning as the immediate render below.
                this._rotatePhoto();
            } else {
                this._overlay.removeWidget(this._photo.actor);
            }
        });

        this._calendarEnabledChangedId = this._settings.connect('changed::calendar-enabled', () => {
            const enabled = this._settings.get_boolean('calendar-enabled');
            if (enabled === this._calendarVisible)
                return;

            this._calendarVisible = enabled;
            if (enabled) {
                const px = this._settings.get_int('calendar-x');
                const py = this._settings.get_int('calendar-y');
                this._overlay.addWidget(this._calendar.actor,
                    px < 0 ? CALENDAR_DEFAULT_X : px, py < 0 ? CALENDAR_DEFAULT_Y : py);
            } else {
                this._overlay.removeWidget(this._calendar.actor);
            }
        });

        this._screenTimeEnabledChangedId = this._settings.connect('changed::screentime-enabled', () => {
            const enabled = this._settings.get_boolean('screentime-enabled');
            if (enabled === this._screenTimeVisible)
                return;

            this._screenTimeVisible = enabled;
            if (enabled) {
                const px = this._settings.get_int('screentime-x');
                const py = this._settings.get_int('screentime-y');
                this._overlay.addWidget(this._screenTime.actor,
                    px < 0 ? SCREENTIME_DEFAULT_X : px, py < 0 ? SCREENTIME_DEFAULT_Y : py);
                this._refreshScreenTime();
            } else {
                this._overlay.removeWidget(this._screenTime.actor);
            }
        });

        this._gifEnabledChangedId = this._settings.connect('changed::gif-enabled', () => {
            const enabled = this._settings.get_boolean('gif-enabled');
            if (enabled === this._gifVisible)
                return;

            this._gifVisible = enabled;
            if (enabled) {
                const px = this._settings.get_int('gif-x');
                const py = this._settings.get_int('gif-y');
                this._overlay.addWidget(this._gif.actor,
                    px < 0 ? GIF_DEFAULT_X : px, py < 0 ? GIF_DEFAULT_Y : py);
                this._loadGif();
            } else {
                this._gifCancellable?.cancel();
                this._gif.stop();
                this._overlay.removeWidget(this._gif.actor);
            }
        });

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

        // This both renders whatever's cached immediately (or an empty
        // grid if there's no username/cache yet) and kicks off a real
        // fetch, so a username already configured from a previous session
        // doesn't wait up to 30 minutes, or need retyping, for fresh data.
        this._refreshGithub();

        this._photoIntervalChangedId = this._settings.connect('changed::photo-rotation-interval', () => {
            this._startPhotoRotationTimer();
        });
        this._startPhotoRotationTimer();

        // Same reasoning as the GitHub graph above: render immediately
        // rather than leaving the widget blank for a full interval.
        this._rotatePhoto();

        this._screenTimeTimerId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT, SCREENTIME_REFRESH_INTERVAL_SECONDS, () => {
                this._refreshScreenTime();
                return GLib.SOURCE_CONTINUE;
            });
        this._refreshScreenTime();

        this._gifReloadDelayId = null;
        this._gifSettingIds = ['gif-path', 'gif-shape', 'gif-fit', 'gif-reload-nonce'].map(
            key => this._settings.connect(`changed::${key}`, () => this._loadGif()));
        this._interfaceSettings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
        this._animationsChangedId = this._interfaceSettings.connect(
            'changed::enable-animations', () => this._loadGif());
        // Frames are made for one monitor scale.
        this._gifScaleChangedId = this._gif.actor.connect('resource-scale-changed', () => {
            if (this._gif.actor.get_resource_scale() !== this._gifScale)
                this._loadGif();
        });
        this._loadGif();
    }

    _queueGifReload() {
        if (this._gifReloadDelayId)
            GLib.source_remove(this._gifReloadDelayId);

        // Holding down the radius button changes it many times a second.
        this._gifReloadDelayId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, GIF_RADIUS_DELAY_MS, () => {
            this._gifReloadDelayId = null;
            this._loadGif();
            return GLib.SOURCE_REMOVE;
        });
    }

    async _loadGif() {
        if (!this._gifVisible)
            return;

        this._gifCancellable?.cancel();
        const cancellable = new Gio.Cancellable();
        this._gifCancellable = cancellable;

        const gif = this._gif;
        const shape = this._settings.get_string('gif-shape');
        const fit = this._settings.get_string('gif-fit');
        const path = normalizePath(this._settings.get_string('gif-path'), GLib.get_home_dir());
        const [slotWidth, slotHeight] = GifWidget.slotSize(shape);
        this._gifScale = gif.actor.get_resource_scale();
        const show = state => {
            gif.setShape(shape);
            gif.showStatus(state);
        };

        if (path === '') {
            show('empty');
            return;
        }
        // A GIF that is already playing stays until the new one is ready.
        if (!gif.isPlaying)
            show('loading');

        try {
            const frames = await loadGif(path, {
                slotWidth,
                slotHeight,
                scale: this._gifScale,
                fit,
                radius: GifWidget.slotRadius(this._settings.get_int('corner-radius')),
                animate: this._interfaceSettings.get_boolean('enable-animations'),
            }, cancellable);
            // The extension may have been disabled, or a newer load started,
            // while this one was finishing.
            if (cancellable.is_cancelled())
                return;
            gif.setShape(shape);
            gif.play(frames, fit);
        } catch (e) {
            if (cancellable.is_cancelled())
                return;
            show(e instanceof GifError ? e.kind : 'missing');
            // GifError messages never contain the file's location.
            if (e instanceof GifError)
                console.warn(`gnome-widgets: GIF not loaded: ${e.message}`);
            else
                logError(e, 'gnome-widgets: showing the GIF failed');
        }
    }

    async _refreshScreenTime() {
        if (!this._screenTimeVisible)
            return;

        this._screenTimeCancellable?.cancel();
        const cancellable = new Gio.Cancellable();
        this._screenTimeCancellable = cancellable;

        try {
            const text = await readHistory(cancellable);
            // The extension may have been disabled, or a newer read started,
            // while this one was finishing.
            if (cancellable.is_cancelled())
                return;
            this._screenTime.setHours(weekHours(parseTransitions(text), new Date()));
        } catch (e) {
            // Keep showing the last good values.
            if (!cancellable.is_cancelled())
                logError(e, 'gnome-widgets: reading screen time failed');
        }
    }

    _startPhotoRotationTimer() {
        if (this._photoRotationTimerId)
            GLib.source_remove(this._photoRotationTimerId);

        this._photoRotationTimerId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT, this._settings.get_int('photo-rotation-interval'), () => {
                this._rotatePhoto();
                return GLib.SOURCE_CONTINUE;
            });
    }

    _rotatePhoto() {
        // Guard against doing any folder scan or (worst case) a one-time
        // 400-600ms blocking decode for a widget that isn't even visible --
        // photo-enabled defaults to false, so this matters for most users
        // until they turn it on.
        if (!this._photoVisible)
            return;

        try {
            const files = excludeFailed(listPhotoFiles(), this._failedPhotoKeys);
            const picked = pickNextPhoto(files.map(f => f.path), this._currentPhotoPath);

            if (picked === null) {
                this._photo.showEmpty();
                this._currentPhotoPath = null;
                return;
            }

            if (picked === this._currentPhotoPath)
                return;

            const entry = files.find(f => f.path === picked);
            const thumbnailPath = getThumbnail(entry.path, entry.mtimeSeconds);
            if (thumbnailPath === null) {
                // Corrupt/undecodable file -- remember it so the next
                // tick's pickNextPhoto excludes it instead of looping on
                // the same pick, and leave the current photo showing.
                this._failedPhotoKeys.add(`${entry.path}:${entry.mtimeSeconds}`);
                return;
            }

            this._photo.setPhoto(thumbnailPath);
            this._currentPhotoPath = picked;
        } catch (e) {
            // This render path (St CSS background-image, GdkPixbuf decode,
            // the rotation timer callback itself) has never run inside a
            // live Shell before this extension's first real session
            // restart. An uncaught exception here would either kill the
            // timer silently or, if thrown from the immediate call in
            // enable(), leave the extension in ERROR state with disable()
            // never running -- cheap insurance either way.
            logError(e, 'gnome-widgets: photo booth rotation failed');
        }
    }

    _renderGithubGrid(days) {
        const today = GLib.DateTime.new_now_local().format('%Y-%m-%d');
        const grid = layoutGrid(computeLevels(selectWindow(days, today)), today);
        this._github.setGrid(grid);
    }

    async _refreshGithub() {
        const username = this._settings.get_string('github-username');

        if (this._githubCancellable)
            this._githubCancellable.cancel();

        if (!username) {
            this._githubCancellable = null;
            this._renderGithubGrid([]);
            return;
        }

        // Switch to this username's own cache (or an empty grid) right
        // away, so a username change never leaves a *different* user's
        // graph on screen while the real fetch is in flight or if it fails.
        const cached = loadCache(username);
        const cachedDays = cached ? cached.days : null;
        this._renderGithubGrid(cachedDays ?? []);

        this._githubCancellable = new Gio.Cancellable();
        try {
            const html = await fetchContributionsHtml(username, this._githubCancellable);
            const parsedDays = parseContributionsHtml(html);
            // A 200 response that parses to zero day cells means something
            // went wrong upstream (markup change, interstitial, rate limit),
            // not that the user really has none -- GitHub always emits a
            // cell per day, even "No contributions" ones. Don't let that
            // overwrite a good cache; resolveRenderDays falls back to it.
            if (parsedDays.length > 0)
                saveCache(username, parsedDays);
            this._renderGithubGrid(resolveRenderDays(parsedDays, cachedDays));
        } catch (e) {
            // Network failure, bad username, or a cancelled request --
            // the cache-or-empty render above already reflects this
            // username; leave it alone rather than clearing it further.
        }
    }

    _applyBlur() {
        const widgets = [this._clock, this._github, this._photo, this._calendar, this._screenTime, this._gif];
        this._overlay.setBlur(widgets.map(widget => widget.actor), this._settings.get_boolean('blur-enabled'));
    }

    disable() {
        this._settings.disconnect(this._blurChangedId);
        this._blurChangedId = null;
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
        this._settings.disconnect(this._photoEnabledChangedId);
        this._photoEnabledChangedId = null;
        this._settings.disconnect(this._photoIntervalChangedId);
        this._photoIntervalChangedId = null;
        this._settings.disconnect(this._calendarEnabledChangedId);
        this._calendarEnabledChangedId = null;
        this._settings.disconnect(this._screenTimeEnabledChangedId);
        this._screenTimeEnabledChangedId = null;
        this._settings.disconnect(this._gifEnabledChangedId);
        this._gifEnabledChangedId = null;
        this._gifSettingIds.forEach(id => this._settings.disconnect(id));
        this._gifSettingIds = null;
        this._interfaceSettings.disconnect(this._animationsChangedId);
        this._animationsChangedId = null;
        this._interfaceSettings = null;

        this._clock.disconnect(this._positionChangedId);
        this._positionChangedId = null;
        this._github.disconnect(this._githubPositionChangedId);
        this._githubPositionChangedId = null;
        this._photo.disconnect(this._photoPositionChangedId);
        this._photoPositionChangedId = null;
        this._calendar.disconnect(this._calendarPositionChangedId);
        this._calendarPositionChangedId = null;
        this._screenTime.disconnect(this._screenTimePositionChangedId);
        this._screenTimePositionChangedId = null;
        this._gif.disconnect(this._gifPositionChangedId);
        this._gifPositionChangedId = null;
        this._gif.actor.disconnect(this._gifScaleChangedId);
        this._gifScaleChangedId = null;

        if (this._githubDebounceId) {
            GLib.source_remove(this._githubDebounceId);
            this._githubDebounceId = null;
        }
        GLib.source_remove(this._githubRefreshTimerId);
        this._githubRefreshTimerId = null;
        GLib.source_remove(this._photoRotationTimerId);
        this._photoRotationTimerId = null;
        GLib.source_remove(this._screenTimeTimerId);
        this._screenTimeTimerId = null;
        if (this._gifReloadDelayId) {
            GLib.source_remove(this._gifReloadDelayId);
            this._gifReloadDelayId = null;
        }

        if (this._githubCancellable) {
            this._githubCancellable.cancel();
            this._githubCancellable = null;
        }

        this._screenTimeCancellable?.cancel();
        this._screenTimeCancellable = null;

        this._gifCancellable?.cancel();
        this._gifCancellable = null;

        this._theme.destroy();
        this._clock.destroy();
        this._github.destroy();
        this._photo.destroy();
        this._calendar.destroy();
        this._screenTime.destroy();
        this._gif.destroy();
        this._overlay.destroy();

        this._theme = null;
        this._clock = null;
        this._github = null;
        this._photo = null;
        this._calendar = null;
        this._screenTime = null;
        this._gif = null;
        this._overlay = null;
        this._settings = null;
        this._clockVisible = null;
        this._githubVisible = null;
        this._photoVisible = null;
        this._calendarVisible = null;
        this._screenTimeVisible = null;
        this._gifVisible = null;
        this._gifScale = null;
        this._currentPhotoPath = null;
        this._failedPhotoKeys = null;
    }
}
