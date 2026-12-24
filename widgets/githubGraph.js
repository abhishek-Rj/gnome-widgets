import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Cairo from 'gi://cairo';
import { exceedsDragThreshold } from '../lib/dragLogic.js';
import { rectsOverlap } from '../lib/overlap.js';
import { getOccupiedRects } from '../ui/ding.js';
import { CARD_STYLE_CLASS } from '../ui/card.js';

const DRAG_THRESHOLD_PX = 6;
const CARD_WIDTH = 352;
const CARD_HEIGHT = 168;

const GRID_COLUMNS = 16;
const GRID_ROWS = 7;
const GRID_GAP = 4;
const CELL_RADIUS = 4;
const CONTENT_MARGIN = 16;
// Derived from the content box, not hardcoded, so the grid always
// exactly fills it even if these numbers are revisited later.
const CELL_WIDTH = (320 - (GRID_COLUMNS - 1) * GRID_GAP) / GRID_COLUMNS;
const CELL_HEIGHT = (136 - (GRID_ROWS - 1) * GRID_GAP) / GRID_ROWS;

// Exact tokens from docs/design/github/references/tokens.css.
const GRAPH_LEVEL_COLOR = {
    light: [
        [0x17 / 255, 0x18 / 255, 0x1a / 255, 0.08],
        [0xb4 / 255, 0xef / 255, 0xbf / 255, 1],
        [0x62 / 255, 0xd5 / 255, 0x7d / 255, 1],
        [0x2d / 255, 0xa4 / 255, 0x4e / 255, 1],
        [0x14 / 255, 0x77 / 255, 0x3a / 255, 1],
    ],
    dark: [
        [1, 1, 1, 0.10],
        [0x1e / 255, 0x5e / 255, 0x34 / 255, 1],
        [0x2b / 255, 0x8a / 255, 0x46 / 255, 1],
        [0x43 / 255, 0xb8 / 255, 0x62 / 255, 1],
        [0x7b / 255, 0xe4 / 255, 0x95 / 255, 1],
    ],
};

function emptyGrid() {
    return Array.from({ length: GRID_COLUMNS }, () =>
        Array.from({ length: GRID_ROWS }, () => ({ date: '', count: 0, level: 0 })));
}

function roundedRectPath(cr, x, y, w, h, r) {
    cr.newSubPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, 3 * Math.PI / 2);
    cr.closePath();
}

export const GithubGraphWidget = GObject.registerClass({
    Signals: {
        'position-changed': { param_types: [GObject.TYPE_INT, GObject.TYPE_INT] },
    },
}, class GithubGraphWidget extends GObject.Object {
    _init(cornerRadius, theme) {
        super._init();

        this._themeClass = null;
        this._theme = theme;
        this._grab = null;
        this._dragging = false;
        this._dragStart = null;
        this._actorStart = null;
        this._grid = emptyGrid();

        this.actor = new St.Widget({
            style_class: CARD_STYLE_CLASS,
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            width: CARD_WIDTH,
            height: CARD_HEIGHT,
            // Keeps the box-shadow's own blur from painting past this
            // widget's declared box.
            clip_to_allocation: true,
        });

        this._face = new St.DrawingArea({ x_expand: true, y_expand: true });
        this._face.connect('repaint', area => this._repaint(area));
        this.actor.add_child(this._face);

        this.setCornerRadius(cornerRadius);
        this.setTheme(theme);

        this._pressId = this.actor.connect('button-press-event', this._onButtonPress.bind(this));
        this._motionId = this.actor.connect('motion-event', this._onMotion.bind(this));
        this._releaseId = this.actor.connect('button-release-event', this._onButtonRelease.bind(this));
    }

    setGrid(grid) {
        this._grid = grid;
        this._face.queue_repaint();
    }

    _repaint(area) {
        const cr = area.get_context();
        const colors = GRAPH_LEVEL_COLOR[this._theme === 'dark' ? 'dark' : 'light'];

        for (let col = 0; col < GRID_COLUMNS; col++) {
            for (let row = 0; row < GRID_ROWS; row++) {
                const cell = this._grid[col][row];
                if (!cell)
                    continue;

                const x = CONTENT_MARGIN + col * (CELL_WIDTH + GRID_GAP);
                const y = CONTENT_MARGIN + row * (CELL_HEIGHT + GRID_GAP);
                const [r, g, b, a] = colors[cell.level];
                roundedRectPath(cr, x, y, CELL_WIDTH, CELL_HEIGHT, CELL_RADIUS);
                cr.setSourceRGBA(r, g, b, a);
                cr.fill();
            }
        }

        cr.$dispose();
    }

    _onButtonPress(actor, event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY)
            return Clutter.EVENT_PROPAGATE;

        this._dragStart = event.get_coords();
        this._actorStart = actor.get_position();
        this._dragging = false;
        this._grab = global.stage.grab(actor);
        return Clutter.EVENT_STOP;
    }

    _onMotion(actor, event) {
        if (!this._grab)
            return Clutter.EVENT_PROPAGATE;

        const [x, y] = event.get_coords();
        const dx = x - this._dragStart[0];
        const dy = y - this._dragStart[1];

        if (!this._dragging && exceedsDragThreshold(dx, dy, DRAG_THRESHOLD_PX))
            this._dragging = true;

        if (this._dragging)
            actor.set_position(this._actorStart[0] + dx, this._actorStart[1] + dy);

        return Clutter.EVENT_STOP;
    }

    _onButtonRelease(actor, _event) {
        if (!this._grab)
            return Clutter.EVENT_PROPAGATE;

        this._grab.dismiss();
        this._grab = null;

        if (this._dragging) {
            this._dragging = false;

            const [x, y] = actor.get_position();
            const candidateRect = { x, y, width: actor.get_width(), height: actor.get_height() };
            const occupied = getOccupiedRects();
            const collides = occupied.some(rect => rectsOverlap(candidateRect, rect));

            if (collides) {
                actor.set_position(this._actorStart[0], this._actorStart[1]);
            } else {
                this.emit('position-changed', x, y);
            }
        }

        return Clutter.EVENT_STOP;
    }

    setCornerRadius(px) {
        this.actor.set_style(`border-radius: ${px}px;`);
        this._face.queue_repaint();
    }

    setTheme(theme) {
        if (this._themeClass)
            this.actor.remove_style_class_name(this._themeClass);
        this._theme = theme;
        this._themeClass = theme === 'dark' ? 'gw-theme-dark' : 'gw-theme-light';
        this.actor.add_style_class_name(this._themeClass);
        this._face.queue_repaint();
    }

    destroy() {
        this.actor.disconnect(this._pressId);
        this.actor.disconnect(this._motionId);
        this.actor.disconnect(this._releaseId);
        this.actor.destroy();
    }
});
