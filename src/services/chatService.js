import apiInstant from './apiInstant';
import { CHAT_ENDPOINTS } from '../constant/chat';

// Create or get conversation
export async function createConversation(userId) {
    const { data } = await apiInstant.post(
        CHAT_ENDPOINTS.CREATE_CONVERSATION(userId)
    );

    return data;
}

// Get all conversations
export async function getConversations() {
    const { data } = await apiInstant.get(
        CHAT_ENDPOINTS.CONVERSATIONS
    );

    return data;
}

// Get conversation messages
export async function getMessages(conversationId, params = {}) {
    const { data } = await apiInstant.get(
        CHAT_ENDPOINTS.MESSAGES(conversationId),
        { params }
    );

    return data;
}

// Send message
export async function sendMessage(conversationId, payload) {
    const { data } = await apiInstant.post(
        CHAT_ENDPOINTS.MESSAGES(conversationId),
        payload
    );

    return data;
}