import St from 'gi://St';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export class OverlayManager {
    constructor() {
        this._container = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
        Main.layoutManager._backgroundGroup.add_child(this._container);
    }

    addWidget(actor, x, y) {
        actor.set_position(x, y);
        this._container.add_child(actor);
    }

    removeWidget(actor) {
        this._container.remove_child(actor);
    }

    destroy() {
        this._container.destroy();
    }
}
