import St from 'gi://St';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// Blur my Shell's documented way for other extensions to ask for blur. Without
// that extension it does nothing, and the cards stay solid (see stylesheet.css).
const BLUR_STYLE_CLASS = 'bms-popup-blur-target';

export class OverlayManager {
    constructor() {
        this._container = new St.Widget({ layout_manager: new Clutter.FixedLayout() });
        Main.layoutManager._backgroundGroup.add_child(this._container);
    }

    addWidget(actor, x, y) {
        actor.set_position(x, y);
        this._container.add_child(actor);
        if (actor.has_style_class_name(BLUR_STYLE_CLASS))
            this._reattach();
    }

    removeWidget(actor) {
        this._container.remove_child(actor);
    }

    // Takes every widget's actor, as hidden widgets are not in the container.
    setBlur(actors, enabled) {
        for (const actor of actors) {
            if (enabled)
                actor.add_style_class_name(BLUR_STYLE_CLASS);
            else
                actor.remove_style_class_name(BLUR_STYLE_CLASS);
        }

        if (enabled)
            this._reattach();
    }

    // Blur my Shell notices a removed class by itself, but looks for new
    // cards only when an actor is added next to the wallpaper, so add the
    // container again, in the same place.
    _reattach() {
        const group = this._container.get_parent();
        const index = group.get_children().indexOf(this._container);
        group.remove_child(this._container);
        group.insert_child_at_index(this._container, index);
    }

    destroy() {
        this._container.destroy();
    }
}
