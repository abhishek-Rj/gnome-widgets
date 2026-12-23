const MAX_DECODED_BYTES = 300 * 1000 * 1000;
const MAX_RESIZED_BYTES = 200 * 1000 * 1000;
const BYTES_PER_PIXEL = 4;

const FAST_DELAY_LIMIT_MS = 10;
const FAST_DELAY_REPLACEMENT_MS = 100;

const HEADER_LENGTH = 13;
const EXTENSION = 0x21;
const GRAPHIC_CONTROL = 0xf9;
const IMAGE = 0x2c;

const STATUS_TEXT = {
    empty: {
        title: 'Choose a GIF',
        wide: 'Pick a GIF file in the widget settings and it plays here.',
        square: 'in widget settings',
    },
    loading: {
        title: 'Loading GIF',
        wide: 'Reading the file.',
        square: '',
    },
    missing: {
        title: 'Could not load GIF',
        wide: 'Check the file location in the widget settings.',
        square: 'Check the location',
    },
    notGif: {
        title: 'Not a GIF',
        wide: 'That file is not a GIF. Choose a .gif file.',
        square: 'Choose a .gif file',
    },
    tooLarge: {
        title: 'GIF is too large',
        wide: 'Use a smaller or shorter GIF.',
        square: 'Use a smaller one',
    },
};

export function statusText(state) {
    return STATUS_TEXT[state];
}

export function hasGifSignature(bytes) {
    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    return signature === 'GIF87a' || signature === 'GIF89a';
}

function colorTableLength(flags) {
    return flags & 0x80 ? 3 * 2 ** ((flags & 0x07) + 1) : 0;
}

// Returns the position after a chain of data blocks, or null if it is cut off.
function skipDataBlocks(bytes, position) {
    while (position < bytes.length) {
        const length = bytes[position];
        position += 1 + length;
        if (length === 0)
            return position;
    }
    return null;
}

// Reads the size, frame count and delays without decoding any picture, so a
// file that would need gigabytes can be refused first. Counts only complete
// frames; `end` is where the last one stops. Returns null when there are none.
export function gifInfo(bytes) {
    if (bytes.length < HEADER_LENGTH || !hasGifSignature(bytes))
        return null;

    const uint16 = at => bytes[at] | bytes[at + 1] << 8;
    let width = uint16(6);
    let height = uint16(8);
    let position = HEADER_LENGTH + colorTableLength(bytes[10]);
    let delay = 0;
    let end = 0;
    const delays = [];

    while (position < bytes.length) {
        if (bytes[position] === EXTENSION) {
            const isControl = bytes[position + 1] === GRAPHIC_CONTROL;
            const next = skipDataBlocks(bytes, position + 2);
            if (next === null)
                break;
            // Stored in hundredths of a second.
            if (isControl && bytes[position + 2] >= 4)
                delay = uint16(position + 4) * 10;
            position = next;
        } else if (bytes[position] === IMAGE && position + 10 <= bytes.length) {
            const right = uint16(position + 1) + uint16(position + 5);
            const bottom = uint16(position + 3) + uint16(position + 7);
            const dataStart = position + 10 + colorTableLength(bytes[position + 9]) + 1;
            const next = skipDataBlocks(bytes, dataStart);
            if (next === null)
                break;
            width = Math.max(width, right);
            height = Math.max(height, bottom);
            delays.push(delay);
            delay = 0;
            position = next;
            end = next;
        } else {
            break;
        }
    }

    if (delays.length === 0 || width === 0 || height === 0)
        return null;
    return { width, height, frames: delays.length, delays, end };
}

export function isTooLarge({ width, height, frames }, slotWidth, slotHeight, scale) {
    const decoded = width * height * BYTES_PER_PIXEL * frames;
    const resized = slotWidth * slotHeight * scale * scale * BYTES_PER_PIXEL * frames;
    return decoded > MAX_DECODED_BYTES || resized > MAX_RESIZED_BYTES;
}

// Browsers do the same: such GIFs were never meant to play that fast.
export function frameDelay(ms) {
    return ms <= FAST_DELAY_LIMIT_MS ? FAST_DELAY_REPLACEMENT_MS : ms;
}

// Where the whole picture goes, relative to the slot. A negative x or y means
// that part is cropped.
export function fitRect(sourceWidth, sourceHeight, slotWidth, slotHeight, fit) {
    const scales = [slotWidth / sourceWidth, slotHeight / sourceHeight];
    const cover = fit !== 'contain';
    const scale = cover ? Math.max(...scales) : Math.min(...scales);
    const size = (source, slot) => {
        const scaled = Math.round(source * scale);
        return cover ? Math.max(slot, scaled) : Math.min(slot, Math.max(1, scaled));
    };

    const width = size(sourceWidth, slotWidth);
    const height = size(sourceHeight, slotHeight);
    return {
        x: Math.floor((slotWidth - width) / 2),
        y: Math.floor((slotHeight - height) / 2),
        width,
        height,
    };
}

// Fades out the alpha of RGBA pixels outside a rounded rectangle, in place.
export function roundCorners(pixels, width, height, stride, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    for (let y = 0; y < Math.ceil(r); y++) {
        for (let x = 0; x < Math.ceil(r); x++) {
            const distance = Math.hypot(r - x - 0.5, r - y - 0.5);
            const coverage = Math.max(0, Math.min(1, r - distance + 0.5));
            if (coverage === 1)
                continue;
            // A set, because in a tiny picture two corners can share a pixel.
            const alphas = new Set();
            for (const row of [y, height - 1 - y]) {
                for (const column of [x, width - 1 - x])
                    alphas.add(row * stride + column * BYTES_PER_PIXEL + 3);
            }
            for (const at of alphas)
                pixels[at] = Math.round(pixels[at] * coverage);
        }
    }
}

export function normalizePath(text, home) {
    const path = text.trim();
    if (path.startsWith('~/'))
        return home + path.slice(1);
    if (path.startsWith('file://')) {
        const encoded = path.slice('file://'.length);
        try {
            return decodeURIComponent(encoded);
        } catch {
            return encoded;
        }
    }
    return path;
}
