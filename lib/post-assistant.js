const sessions = new Map();


function getSession(userId) {
    return sessions.get(String(userId));
}


function createSession(userId, data = {}) {
    const session = {
        userId: String(userId),
        step: 'channel',
        channelId: null,
        mediaType: null,
        media: [],
        blockQuote: false,
        blockType: 'paragraph',
        text: '',
        blocks: [],
        paragraphStyle: 'normal',
        buttonMode: null,
        richButtons: [],
        inlineButtons: [],
        ...data
    };
    sessions.set(String(userId), session);
    return session;
}


function updateSession(userId, updates) {
    const session = getSession(userId);
    if (!session) return null;
    Object.assign(session, updates);
    return session;
}


function clearSession(userId) {
    sessions.delete(String(userId));
}


module.exports = {
    getSession,
    createSession,
    updateSession,
    clearSession
};
