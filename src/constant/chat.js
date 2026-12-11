export const CHAT_ENDPOINTS = {
    CONVERSATIONS: '/chat/conversations',

    CREATE_CONVERSATION: (userId) =>
        `/chat/conversations/${userId}`,

    MESSAGES: (conversationId) =>
        `/chat/conversations/${conversationId}/messages`,
};