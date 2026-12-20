export function isImageFile(filename) {
    return /\.(png|jpe?g|webp|gif|bmp)$/i.test(filename);
}

export function pickNextPhoto(files, currentFile, random = Math.random) {
    if (files.length === 0)
        return null;
    const candidates = files.length > 1 ? files.filter(f => f !== currentFile) : files;
    return candidates[Math.floor(random() * candidates.length)];
}

export function computeCoverLayout(srcW, srcH, boxW, boxH) {
    const scale = Math.max(boxW / srcW, boxH / srcH);
    const width = srcW * scale;
    const height = srcH * scale;
    return { width, height, x: (boxW - width) / 2, y: (boxH - height) / 2 };
}

export function photoInnerRadius(outerRadius) {
    return Math.max(0, outerRadius - 6);
}

function fnv1a(str) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}

export function photoThumbnailFileName(sourcePath, mtimeSeconds) {
    return `photo-${fnv1a(sourcePath)}-${mtimeSeconds}.png`;
}
