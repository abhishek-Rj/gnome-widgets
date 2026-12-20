export function cacheFileName(username) {
    return `github-${username.replace(/[^a-zA-Z0-9-]/g, '_')}.json`;
}
