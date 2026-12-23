// Runs `draw` when a St.DrawingArea needs drawing, but only while it is on
// the desktop. A widget that is switched off still gets repaints, from its
// timer or a theme change, and has no font to draw with then. GNOME asks for
// a new repaint when the widget is switched on again.
export function connectRepaint(area, draw) {
    area.connect('repaint', () => {
        if (area.get_stage() !== null)
            draw(area);
    });
}
