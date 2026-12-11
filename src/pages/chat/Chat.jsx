
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowLeft,
    Loader2,
    MessageSquare,
    Search,
    Send,
    User,
} from 'lucide-react';
import toast from 'react-hot-toast';

import { getUsers } from '../../services/authService';
import {
    createConversation,
    getMessages,
    sendMessage,
} from '../../services/chatService';

import { useAuthStore } from '../../store/authStore';
import socket from '../../socket/socket.js';

function formatTime(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    return date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
    });
}

function normalizeMessage(message) {
    return {
        id: message.id,
        conversationId: message.conversation_id ?? message.conversationId,
        senderId: message.sender_id ?? message.senderId,
        text: message.content ?? message.text ?? message.message ?? '',
        createdAt: message.created_at ?? message.createdAt,
    };
}

export default function Chat() {
    const { user: currentUser, isAuthenticated } = useAuthStore();

    const [searchQuery, setSearchQuery] = useState('');
    const [selectedUser, setSelectedUser] = useState(null);
    const [activeConversation, setActiveConversation] = useState(null);
    const [messageText, setMessageText] = useState('');
    const [isOpeningChat, setIsOpeningChat] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [receivedMessages, setReceivedMessages] = useState([]);
    const [onlineUserIds, setOnlineUserIds] = useState([]);

    const messagesEndRef = useRef(null);

    // Load users
    const {
        data: usersResponse,
        isLoading: isUsersLoading,
        isError: isUsersError,
    } = useQuery({
        queryKey: ['users'],
        queryFn: getUsers,
        enabled: isAuthenticated,
    });

    const otherUsers = useMemo(() => {
        const users = usersResponse?.data || [];

        return users.filter(
            (item) => Number(item.id) !== Number(currentUser?.id)
        );
    }, [usersResponse, currentUser?.id]);

    const filteredUsers = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        if (!query) return otherUsers;

        return otherUsers.filter(
            (item) =>
                item.name?.toLowerCase().includes(query) ||
                item.email?.toLowerCase().includes(query)
        );
    }, [otherUsers, searchQuery]);

    // Load conversation messages
    const {
        data: messagesResponse,
        isLoading: isMessagesLoading,
    } = useQuery({
        queryKey: ['chat-messages', activeConversation?.id],
        queryFn: () => getMessages(activeConversation.id),
        enabled: Boolean(activeConversation?.id),
    });

    const oldMessages = useMemo(() => {
        const messages =
            messagesResponse?.data?.messages ??
            messagesResponse?.messages ??
            [];

        return messages.map(normalizeMessage);
    }, [messagesResponse]);

    const activeMessages = useMemo(() => {
        const allMessages = [...oldMessages];

        receivedMessages.forEach((message) => {
            if (
                !allMessages.some(
                    (item) => Number(item.id) === Number(message.id)
                )
            ) {
                allMessages.push(message);
            }
        });

        return allMessages.sort(
            (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
        );
    }, [oldMessages, receivedMessages]);

    // Online / Offline status
    useEffect(() => {
        const handleOnlineUsers = (userIds) => {
            setOnlineUserIds(userIds.map(Number));
        };

        const handlePresenceUpdate = ({ userId, isOnline }) => {
            setOnlineUserIds((prev) => {
                if (isOnline) {
                    return prev.includes(Number(userId))
                        ? prev
                        : [...prev, Number(userId)];
                }

                return prev.filter(
                    (id) => id !== Number(userId)
                );
            });
        };

        const requestOnlineUsers = () => {
            socket.emit(
                'presence:get-online-users',
                handleOnlineUsers
            );
        };

        socket.on('presence:online-users', handleOnlineUsers);
        socket.on('presence:update', handlePresenceUpdate);
        socket.on('connect', requestOnlineUsers);

        // Handle already connected socket
        if (socket.connected) {
            requestOnlineUsers();
        }

        return () => {
            socket.off('presence:online-users', handleOnlineUsers);
            socket.off('presence:update', handlePresenceUpdate);
            socket.off('connect', requestOnlineUsers);
        };
    }, []);

    // Open conversation
    const handleSelectUser = async (item) => {
        try {
            setIsOpeningChat(true);
            setSelectedUser(item);
            setActiveConversation(null);
            setReceivedMessages([]);

            const response = await createConversation(item.id);
            const conversation = response?.data;

            if (!conversation?.id) {
                throw new Error('Conversation ID not received');
            }

            setActiveConversation(conversation);
        } catch (error) {
            console.error('Conversation error:', error);

            toast.error(
                error.response?.data?.message ||
                error.message ||
                'Failed to open conversation'
            );
        } finally {
            setIsOpeningChat(false);
        }
    };

    // Join conversation room and rejoin after reconnect
    useEffect(() => {
        if (!activeConversation?.id) return;

        const joinRoom = () => {
            socket.emit(
                'conversation:join',
                { conversationId: activeConversation.id },
                (response) => {
                    if (!response?.success) {
                        toast.error(
                            response?.message || 'Unable to join conversation'
                        );
                    } else {
                        console.log(
                            'Joined conversation:',
                            response.conversationId
                        );
                    }
                }
            );
        };

        socket.on('connect', joinRoom);

        if (socket.connected) {
            joinRoom();
        }

        return () => {
            socket.off('connect', joinRoom);
        };
    }, [activeConversation?.id]);

    // Receive real-time messages
    useEffect(() => {
        const handleIncomingMessage = (payload) => {
            if (!payload) return;

            const message = normalizeMessage(payload);

            if (
                Number(message.conversationId) !==
                Number(activeConversation?.id)
            ) {
                return;
            }

            // Ignore own message because REST response handles sender
            if (Number(message.senderId) === Number(currentUser?.id)) {
                return;
            }

            setReceivedMessages((previous) => {
                if (
                    previous.some(
                        (item) => Number(item.id) === Number(message.id)
                    )
                ) {
                    return previous;
                }

                return [...previous, message];
            });
        };

        socket.on('message:receive', handleIncomingMessage);

        return () => {
            socket.off('message:receive', handleIncomingMessage);
        };
    }, [activeConversation?.id, currentUser?.id]);

    // Auto scroll
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: 'smooth',
        });
    }, [activeMessages]);

    // Send message
    const handleSendMessage = async (event) => {
        event.preventDefault();

        const content = messageText.trim();

        if (!content || !activeConversation?.id || isSending) return;

        try {
            setIsSending(true);

            const response = await sendMessage(activeConversation.id, {
                content,
                messageType: 'text',
            });

            const savedMessage =
                response?.data?.message ??
                response?.data ??
                response?.messageData;

            if (!savedMessage?.id) {
                throw new Error('Message was not saved correctly');
            }

            const normalized = normalizeMessage(savedMessage);

            setReceivedMessages((previous) => {
                if (
                    previous.some(
                        (item) => Number(item.id) === Number(normalized.id)
                    )
                ) {
                    return previous;
                }

                return [...previous, normalized];
            });

            setMessageText('');
        } catch (error) {
            console.error('Send message error:', error);

            toast.error(
                error.response?.data?.message || 'Failed to send message'
            );
        } finally {
            setIsSending(false);
        }
    };

    return (
        <div className="flex h-[calc(100dvh-5.5rem)] sm:h-[calc(100dvh-6.5rem)] sm:min-h-[520px] max-h-[760px] overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">

            {/* Users Sidebar */}
            <aside
                className={`flex w-full flex-col border-r border-border md:w-80 lg:w-96 ${
                    selectedUser ? 'hidden md:flex' : 'flex'
                }`}
            >
                <div className="border-b border-border px-5 py-4">
                    <h1 className="text-lg font-bold tracking-tight text-text">
                        Chats
                    </h1>

                    <p className="text-xs text-muted">
                        {otherUsers.length} users available
                    </p>
                </div>

                {/* Search */}
                <div className="border-b border-border p-3">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />

                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(event) => setSearchQuery(event.target.value)}
                            placeholder="Search users..."
                            className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-3 text-sm text-text placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
                        />
                    </div>
                </div>

                {/* Users */}
                <div className="flex-1 overflow-y-auto">
                    {isUsersLoading ? (
                        <div className="flex justify-center py-12">
                            <Loader2 className="h-5 w-5 animate-spin text-primary" />
                        </div>
                    ) : isUsersError ? (
                        <p className="p-6 text-center text-sm text-danger">
                            Failed to load users
                        </p>
                    ) : filteredUsers.length === 0 ? (
                        <p className="p-6 text-center text-sm text-muted">
                            No users found.
                        </p>
                    ) : (
                        <ul className="divide-y divide-border/60">
                            {filteredUsers.map((item) => {
                                const isSelected =
                                    Number(selectedUser?.id) === Number(item.id);

                                const isOnline = onlineUserIds.includes(
                                    Number(item.id)
                                );

                                return (
                                    <li key={item.id}>
                                        <button
                                            type="button"
                                            onClick={() => handleSelectUser(item)}
                                            className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                                                isSelected
                                                    ? 'border-l-4 border-primary bg-primary/10'
                                                    : 'hover:bg-bg/70'
                                            }`}
                                        >
                                            {/* Profile image + online dot */}
                                            <div className="relative shrink-0">
                                                {item.profile_image ? (
                                                    <img
                                                        src={item.profile_image}
                                                        alt={item.name || 'User'}
                                                        className="h-11 w-11 rounded-full border border-border object-cover"
                                                    />
                                                ) : (
                                                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-bg text-primary">
                                                        <User className="h-5 w-5" />
                                                    </div>
                                                )}

                                                {isOnline && (
                                                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-green-500" />
                                                )}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-semibold capitalize text-text">
                                                    {item.name || '—'}
                                                </p>

                                                <p className="mt-0.5 truncate text-xs text-muted">
                                                    {isOnline
                                                        ? 'Online'
                                                        : item.email || 'Offline'}
                                                </p>
                                            </div>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </aside>

            {/* Chat Window */}
            <section
                className={`flex-1 flex-col bg-bg/40 ${
                    selectedUser ? 'flex' : 'hidden md:flex'
                }`}
            >
                {selectedUser ? (
                    <>
                        {/* Chat Header */}
                        <header className="flex items-center gap-3 border-b border-border bg-surface px-4 py-3.5 sm:px-6">
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedUser(null);
                                    setActiveConversation(null);
                                    setReceivedMessages([]);
                                }}
                                aria-label="Back to users list"
                                className="rounded-lg p-1.5 text-muted hover:bg-bg hover:text-text md:hidden"
                            >
                                <ArrowLeft className="h-5 w-5" />
                            </button>

                            <div className="relative shrink-0">
                                {selectedUser.profile_image ? (
                                    <img
                                        src={selectedUser.profile_image}
                                        alt={selectedUser.name || 'User'}
                                        className="h-10 w-10 rounded-full border border-border object-cover"
                                    />
                                ) : (
                                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-bg text-primary">
                                        <User className="h-4 w-4" />
                                    </div>
                                )}

                                {onlineUserIds.includes(Number(selectedUser.id)) && (
                                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-green-500" />
                                )}
                            </div>

                            <div className="min-w-0">
                                <h2 className="truncate text-sm font-bold capitalize text-text">
                                    {selectedUser.name || '—'}
                                </h2>

                                <p className="truncate text-xs text-muted">
                                    {onlineUserIds.includes(Number(selectedUser.id))
                                        ? 'Online'
                                        : 'Offline'}
                                </p>
                            </div>
                        </header>

                        {/* Messages */}
                        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
                            {isOpeningChat || isMessagesLoading ? (
                                <div className="flex h-full items-center justify-center">
                                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                </div>
                            ) : activeMessages.length === 0 ? (
                                <div className="flex h-full flex-col items-center justify-center text-center">
                                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                                        <MessageSquare className="h-6 w-6" />
                                    </div>

                                    <p className="text-sm font-semibold text-text">
                                        Say hello to {selectedUser.name}
                                    </p>

                                    <p className="mt-1 text-xs text-muted">
                                        Send a message below to start your conversation
                                    </p>
                                </div>
                            ) : (
                                activeMessages.map((message) => {
                                    const isMine =
                                        Number(message.senderId) === Number(currentUser?.id);

                                    return (
                                        <div
                                            key={message.id}
                                            className={`flex ${
                                                isMine ? 'justify-end' : 'justify-start'
                                            }`}
                                        >
                                            <div
                                                className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                                                    isMine
                                                        ? 'rounded-br-sm bg-primary text-surface'
                                                        : 'rounded-bl-sm border border-border bg-surface text-text'
                                                }`}
                                            >
                                                <p className="break-words leading-relaxed">
                                                    {message.text}
                                                </p>

                                                <p
                                                    className={`mt-1 text-right text-[10px] ${
                                                        isMine ? 'text-surface/75' : 'text-muted'
                                                    }`}
                                                >
                                                    {formatTime(message.createdAt)}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })
                            )}

                            <div ref={messagesEndRef} />
                        </div>

                        {/* Message Input */}
                        <form
                            onSubmit={handleSendMessage}
                            className="flex items-center gap-2.5 border-t border-border bg-surface p-3 sm:px-5 sm:py-3.5"
                        >
                            <input
                                type="text"
                                value={messageText}
                                onChange={(event) => setMessageText(event.target.value)}
                                placeholder={`Message ${selectedUser.name || ''}...`}
                                className="flex-1 rounded-xl border border-border bg-bg/60 px-4 py-2.5 text-sm text-text placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />

                            <button
                                type="submit"
                                disabled={!messageText.trim() || isSending || !activeConversation}
                                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-surface transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSending ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Send className="h-4 w-4" />
                                )}

                                <span className="hidden sm:inline">Send</span>
                            </button>
                        </form>
                    </>
                ) : (
                    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                            <MessageSquare className="h-7 w-7" />
                        </div>

                        <h2 className="text-lg font-bold text-text">
                            Select a conversation
                        </h2>

                        <p className="mt-1 max-w-xs text-sm text-muted">
                            Choose a user from the list on the left to view and send messages
                            in real time.
                        </p>
                    </div>
                )}
            </section>
        </div>
    );
}
