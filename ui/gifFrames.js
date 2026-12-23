import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {
    gifInfo, hasGifSignature, isTooLarge, frameDelay, fitRect, roundCorners,
} from '../lib/gif.js';

const MAX_FILE_BYTES = 15 * 1000 * 1000;
const GIF_TRAILER = 0x3b;

Gio._promisify(Gio.File.prototype, 'query_info_async', 'query_info_finish');
Gio._promisify(Gio.File.prototype, 'load_contents_async', 'load_contents_finish');

// `kind` is one of the failure states of statusText() in lib/gif.js. The
// message never contains the file's location, so it is safe to log.
export class GifError extends Error {
    constructor(kind, message) {
        super(message);
        this.kind = kind;
    }
}

// Only what gifInfo() has checked. Some decoders read on past a stray byte or
// refuse a file whose last frame is cut off.
function checkedPart(contents, end) {
    const part = new Uint8Array(end + 1);
    part.set(contents.subarray(0, end));
    part[end] = GIF_TRAILER;
    return part;
}

function decode(bytes, cancellable) {
    const stream = Gio.MemoryInputStream.new_from_bytes(new GLib.Bytes(bytes));
    return new Promise((resolve, reject) => {
        // Decodes in GdkPixbuf's own thread.
        GdkPixbuf.PixbufAnimation.new_from_stream_async(stream, cancellable, (_source, result) => {
            try {
                resolve(GdkPixbuf.PixbufAnimation.new_from_stream_finish(result));
            } catch (e) {
                reject(e);
            }
        });
    });
}

async function readFile(path, cancellable) {
    const file = Gio.File.new_for_path(path);
    const info = await file.query_info_async('standard::type,standard::size',
        Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable);
    // Reading a pipe or device could wait forever.
    if (info.get_file_type() !== Gio.FileType.REGULAR)
        throw new GifError('missing', 'not a regular file');
    if (info.get_size() > MAX_FILE_BYTES)
        throw new GifError('tooLarge', 'file size limit');
    const [contents] = await file.load_contents_async(cancellable);
    return contents;
}

// `slotWidth` and `slotHeight` are the shown size and `scale` the monitor's
// scale. With `animate` false only the first frame is offered.
export async function loadGif(path, options, cancellable) {
    const { slotWidth, slotHeight, scale, animate } = options;
    try {
        const contents = await readFile(path, cancellable);

        const info = gifInfo(contents);
        if (info === null) {
            throw hasGifSignature(contents)
                ? new GifError('missing', 'no complete frame')
                : new GifError('notGif', 'no GIF signature');
        }
        if (isTooLarge(info, slotWidth, slotHeight, scale))
            throw new GifError('tooLarge', 'memory limit');

        const animation = await decode(checkedPart(contents, info.end), cancellable);
        cancellable.set_error_if_cancelled();
        return new GifFrames(animation, animate ? info.delays : info.delays.slice(0, 1), options);
    } catch (e) {
        cancellable.set_error_if_cancelled();
        if (e instanceof GifError)
            throw e;
        // GIO's own message contains the location, so keep only the code.
        throw new GifError('missing', `could not be read (code ${e.code ?? 'unknown'})`);
    }
}

// Frames resized to the slot, with its rounded corners cut out of their alpha
// because St does not clip a child to a rounded shape. Each one is made the
// first time it is needed, then kept.
export class GifFrames {
    constructor(animation, delays, { slotWidth, slotHeight, scale, fit, radius }) {
        this._delays = delays;
        this._width = Math.round(slotWidth * scale);
        this._height = Math.round(slotHeight * scale);
        this._radius = radius * scale;
        this._fit = fit;
        this._frames = [];

        // The decoder picks frames by time; this clock steps it one by one.
        this._time = new GLib.TimeVal();
        this._time.tv_sec = 0;
        this._time.tv_usec = 0;
        this._iter = animation.get_iter(this._time);
    }

    get count() {
        return this._delays.length;
    }

    frame(index) {
        while (this._frames.length <= index)
            this._makeNextFrame();
        return this._frames[index];
    }

    _makeNextFrame() {
        if (this._frames.length > 0)
            this._advance();

        const pixels = this._resize(this._iter.get_pixbuf());
        this._frames.push({ ...pixels, delay: frameDelay(this._delays[this._frames.length]) });

        // Frees every full-size frame.
        if (this._frames.length === this.count)
            this._iter = null;
    }

    _advance() {
        const elapsed = this._time.tv_usec + Math.max(0, this._iter.get_delay_time()) * 1000;
        this._time.tv_sec += Math.floor(elapsed / 1000000);
        this._time.tv_usec = elapsed % 1000000;

        // Just past the boundary: GdkPixbuf 2.44.0 to 2.44.4 still show the
        // old frame at the exact moment it ends.
        const target = new GLib.TimeVal();
        target.tv_sec = this._time.tv_sec;
        target.tv_usec = this._time.tv_usec + 1;
        this._iter.advance(target);
    }

    _resize(source) {
        const width = this._width;
        const height = this._height;
        const sourceWidth = source.get_width();
        const sourceHeight = source.get_height();
        const rect = fitRect(sourceWidth, sourceHeight, width, height, this._fit);

        // Scales only the visible part, so a very long thin GIF does not
        // produce a huge picture on the way.
        const target = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, true, 8, width, height);
        target.fill(0);
        const x = Math.max(0, rect.x);
        const y = Math.max(0, rect.y);
        source.scale(target, x, y, Math.min(width, rect.width), Math.min(height, rect.height),
            rect.x, rect.y, rect.width / sourceWidth, rect.height / sourceHeight,
            GdkPixbuf.InterpType.BILINEAR);

        const stride = target.get_rowstride();
        const pixels = target.get_pixels();
        roundCorners(pixels, width, height, stride, this._radius);
        return { bytes: new GLib.Bytes(pixels), width, height, stride };
    }
}
