
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  MessageSquare,
  Search,
  Send,
  User,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';

import { getUsers } from '../../services/authService';
import {
  createConversation,
  getMessages,
  sendMessage,
} from '../../services/chatService';

import { uploadImageToCloudinary } from '../../utils/cloudinary';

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

// Normalize API and Socket messages into one format
function normalizeMessage(message) {
  return {
    id: message.id,

    conversationId:
      message.conversation_id ?? message.conversationId,

    senderId:
      message.sender_id ?? message.senderId,

    text:
      message.content ?? message.text ?? message.message ?? '',

    messageType:
      message.message_type ?? message.messageType ?? 'text',

    attachmentUrl:
      message.attachment_url ?? message.attachmentUrl ?? null,

    createdAt:
      message.created_at ?? message.createdAt,

    isRead: Boolean(
      Number(message.is_read ?? message.isRead ?? 0)
    ),
  };
}

export default function Chat() {
  const { user: currentUser, isAuthenticated } = useAuthStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [selectedUser, setSelectedUser] = useState(null);
  const [activeConversation, setActiveConversation] = useState(null);

  const [messageText, setMessageText] = useState('');

  const [isOpeningChat, setIsOpeningChat] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const [receivedMessages, setReceivedMessages] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [readMessageIds, setReadMessageIds] = useState(new Set());

  // Image states
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false);

  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  const messagesEndRef = useRef(null);
  const imageInputRef = useRef(null);

  useEffect(() => {
  return () => {
    clearTimeout(typingTimeoutRef.current);
  };
}, []);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 2000);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Cleanup image preview URL
  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // Load paginated and searched users
  const {
    data: usersResponse,
    isLoading: isUsersLoading,
    isFetching: isUsersFetching,
    isError: isUsersError,
  } = useQuery({
    queryKey: ['users', debouncedSearch, page],
    queryFn: () =>
      getUsers({
        search: debouncedSearch,
        page,
      }),
    enabled: isAuthenticated,
    placeholderData: (previousData) => previousData,
  });

  const otherUsers = useMemo(() => {
    const users = usersResponse?.data || [];

    return users.filter(
      (item) => Number(item.id) !== Number(currentUser?.id)
    );
  }, [usersResponse, currentUser?.id]);

  const totalUsers =
    usersResponse?.pagination?.totalUsers ??
    usersResponse?.totalUsers ??
    usersResponse?.total ??
    otherUsers.length;

  const pageLimit = usersResponse?.pagination?.limit ?? 10;

  const totalPages =
    usersResponse?.pagination?.totalPages ??
    usersResponse?.totalPages ??
    Math.max(1, Math.ceil(totalUsers / pageLimit));

  // Load conversation messages
  const {
    data: messagesResponse,
    isLoading: isMessagesLoading,
  } = useQuery({
    queryKey: ['chat-messages', activeConversation?.id],
    queryFn: () => getMessages(activeConversation.id),
    enabled: Boolean(activeConversation?.id),
  });

  // Normalize old messages
  const oldMessages = useMemo(() => {
    const messages =
      messagesResponse?.data?.messages ??
      messagesResponse?.messages ??
      [];

    return messages.map(normalizeMessage);
  }, [messagesResponse]);

  // Combine old and real-time messages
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

    if (socket.connected) {
      requestOnlineUsers();
    }

    return () => {
      socket.off('presence:online-users', handleOnlineUsers);
      socket.off('presence:update', handlePresenceUpdate);
      socket.off('connect', requestOnlineUsers);
    };
  }, []);

  // Stop typing
const stopTyping = () => {
  clearTimeout(typingTimeoutRef.current);

  if (isTypingRef.current && activeConversation?.id) {
    socket.emit("typing:stop", {
      conversationId: activeConversation.id,
    });
  }

  isTypingRef.current = false;
};


// Handle typing
const handleTyping = (value) => {

  if (!activeConversation?.id || !socket.connected) {
    return;
  }

  if (!value.trim()) {
    stopTyping();
    return;
  }

  // Emit typing:start only once
  if (!isTypingRef.current) {
    socket.emit("typing:start", {
      conversationId: activeConversation.id,
    });

    isTypingRef.current = true;
  }

  // Reset previous timer
  clearTimeout(typingTimeoutRef.current);

  // Stop typing after 2 seconds of inactivity
  typingTimeoutRef.current = setTimeout(() => {
    stopTyping();
  }, 500);
};
  // Open conversation
  const handleSelectUser = async (item) => {
    try {
      setIsOpeningChat(true);
      stopTyping();
setIsOtherUserTyping(false);

      setSelectedUser(item);
      setActiveConversation(null);

      setReceivedMessages([]);
      setReadMessageIds(new Set());

      setMessageText('');

      setSelectedImage(null);
      setImagePreview(null);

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

  // Join conversation room and mark messages as read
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
            return;
          }

          console.log(
            'Joined conversation:',
            response.conversationId
          );

          socket.emit(
            'conversation:read',
            { conversationId: activeConversation.id },
            (readResponse) => {
              console.log('Read response:', readResponse);
            }
          );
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

      // Ignore own message. REST response handles sender.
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

      // Mark newly received messages as read
      if (socket.connected) {
        socket.emit('conversation:read', {
          conversationId: activeConversation.id,
        });
      }
    };

    socket.on('message:receive', handleIncomingMessage);

    return () => {
      socket.off('message:receive', handleIncomingMessage);
    };
  }, [activeConversation?.id, currentUser?.id]);

  // Listen for read receipts
  useEffect(() => {
    const handleMessageRead = (data) => {
      if (
        Number(data.conversationId) !==
        Number(activeConversation?.id)
      ) {
        return;
      }

      if (Number(data.readerId) === Number(currentUser?.id)) {
        return;
      }

      const ids = (data.messageIds || []).map(Number);

      setReadMessageIds((previous) => {
        const updated = new Set(previous);

        ids.forEach((id) => updated.add(id));

        return updated;
      });
    };

    socket.on('message:read', handleMessageRead);

    return () => {
      socket.off('message:read', handleMessageRead);
    };
  }, [activeConversation?.id, currentUser?.id]);


  // Listen for typing indicator
useEffect(() => {

  const handleTypingStart = (data) => {

    if (
      Number(data.conversationId) !==
      Number(activeConversation?.id)
    ) {
      return;
    }

    if (Number(data.userId) === Number(currentUser?.id)) {
      return;
    }

    setIsOtherUserTyping(true);
  };


  const handleTypingStop = (data) => {

    if (
      Number(data.conversationId) !==
      Number(activeConversation?.id)
    ) {
      return;
    }

    if (Number(data.userId) === Number(currentUser?.id)) {
      return;
    }

    setIsOtherUserTyping(false);
  };


  socket.on("typing:start", handleTypingStart);
  socket.on("typing:stop", handleTypingStop);


  return () => {
    socket.off("typing:start", handleTypingStart);
    socket.off("typing:stop", handleTypingStop);

    setIsOtherUserTyping(false);
  };

}, [activeConversation?.id, currentUser?.id]);
  // Auto scroll
useEffect(() => {
  messagesEndRef.current?.scrollIntoView({
    behavior: 'smooth',
    block: 'end',
  });
}, [activeMessages, isOtherUserTyping]);

  // Add message to local state without duplicates
  const addMessageToState = (savedMessage) => {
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
  };

  // Send text message
  const handleSendMessage = async (event) => {
    event.preventDefault();

    const content = messageText.trim();
    stopTyping();

    if (!content || !activeConversation?.id || isSending) {
      return;
    }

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

      addMessageToState(savedMessage);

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

  // Select image
  const handleImageSelect = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size should be less than 5 MB');
      event.target.value = '';
      return;
    }

    setSelectedImage(file);

    setImagePreview(URL.createObjectURL(file));

    event.target.value = '';
  };

  // Remove selected image
  const handleRemoveImage = () => {
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }

    setSelectedImage(null);
    setImagePreview(null);

    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  // Upload image and send image message
  const handleSendImage = async () => {
    if (
      !selectedImage ||
      !activeConversation?.id ||
      isUploading
    ) {
      return;
    }

    try {
      setIsUploading(true);

      // 1. Upload using existing Cloudinary helper
      const imageUrl = await uploadImageToCloudinary(
        selectedImage,
        'chat-images'
      );

      if (!imageUrl) {
        throw new Error('Image URL was not received');
      }

      // 2. Save image URL through existing message API
      const response = await sendMessage(
        activeConversation.id,
        {
          messageType: 'image',
          attachmentUrl: imageUrl,
        }
      );

      const savedMessage =
        response?.data?.message ??
        response?.data ??
        response?.messageData;

      if (!savedMessage?.id) {
        throw new Error('Image message was not saved correctly');
      }

      // 3. Add sent image to current chat
      addMessageToState(savedMessage);

      // 4. Clear preview
      handleRemoveImage();

      toast.success('Image sent successfully');

    } catch (error) {
      console.error('Send image error:', error);

      toast.error(
        error.response?.data?.message ||
        error.message ||
        'Image sending failed'
      );

    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] sm:h-[calc(100dvh-6.5rem)] sm:min-h-[520px] max-h-[760px] overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">

      {/* Users Sidebar */}
      <aside
        className={`flex w-full flex-col border-r border-border md:w-80 lg:w-96 ${selectedUser ? 'hidden md:flex' : 'flex'
          }`}
      >
        <div className="border-b border-border px-5 py-4">
          <h1 className="text-lg font-bold tracking-tight text-text">
            Chats
          </h1>

          <p className="text-xs text-muted">
            {totalUsers} {totalUsers === 1 ? 'user' : 'users'} available
          </p>
        </div>

        {/* Search */}
        <div className="border-b border-border p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />

            <input
              type="text"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search by name..."
              aria-label="Search users by name"
              className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-8 text-sm text-text placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
            />

            {isUsersFetching ? (
              <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted" />
            ) : (
              searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted hover:bg-muted/15 hover:text-text"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )
            )}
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
          ) : otherUsers.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">
              No users found.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {otherUsers.map((item) => {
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
                      className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${isSelected
                          ? 'border-l-4 border-primary bg-primary/10'
                          : 'hover:bg-bg/70'
                        }`}
                    >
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
                          {isOnline ? 'Online' : item.email || 'Offline'}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs">
            <button
              type="button"
              disabled={page <= 1 || isUsersFetching}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 font-medium text-text transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>

            <span className="font-medium text-muted">
              Page {page} of {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages || isUsersFetching}
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 font-medium text-text transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </aside>

      {/* Chat Window */}
      <section
        className={`flex-1 flex-col bg-bg/40 ${selectedUser ? 'flex' : 'hidden md:flex'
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
                  setReadMessageIds(new Set());
                  setMessageText('');
                  handleRemoveImage();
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
  {isOtherUserTyping
    ? 'Typing...'
    : onlineUserIds.includes(Number(selectedUser.id))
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

                  const isRead =
                    message.isRead ||
                    readMessageIds.has(Number(message.id));

                  return (
                    <div
                      key={message.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'
                        }`}
                    >
                      <div
                        className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${isMine
                            ? 'rounded-br-sm bg-primary text-surface'
                            : 'rounded-bl-sm border border-border bg-surface text-text'
                          }`}
                      >
                        {/* Image or text message */}
                        {message.messageType === 'image' &&
                          message.attachmentUrl ? (
                          <a
                            href={message.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <img
                              src={message.attachmentUrl}
                              alt="Chat image"
                              loading="lazy"
                              className="max-h-72 max-w-full rounded-lg object-cover"
                            />
                          </a>
                        ) : (
                          <p className="break-words leading-relaxed">
                            {message.text}
                          </p>
                        )}

                        {/* Time and read receipt */}
                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${isMine ? 'text-surface/75' : 'text-muted'
                            }`}
                        >
                          <span>{formatTime(message.createdAt)}</span>

                          {isMine && (
                            <CheckCheck
                              className={`h-4 w-4 ${isRead
                                  ? 'text-blue-400'
                                  : 'text-surface/70'
                                }`}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}


{/* WhatsApp-style typing indicator */}
{isOtherUserTyping && (
  <div className="flex justify-start">
    <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm border border-border bg-surface px-4 py-3 shadow-xs">
      <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.3s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.15s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-muted" />
    </div>
  </div>
)}

<div ref={messagesEndRef} />


             
            </div>

            {/* Image Preview */}
            {imagePreview && (
              <div className="border-t border-border bg-surface px-4 pt-3">
                <div className="relative w-fit">
                  <img
                    src={imagePreview}
                    alt="Selected image preview"
                    className="h-24 w-24 rounded-xl border border-border object-cover"
                  />

                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    disabled={isUploading}
                    aria-label="Remove selected image"
                    className="absolute -right-2 -top-2 rounded-full bg-red-500 p-1 text-white shadow disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Message Input */}
            <form
              onSubmit={handleSendMessage}
              className="flex items-center gap-2.5 border-t border-border bg-surface p-3 sm:px-5 sm:py-3.5"
            >
              {/* Image picker */}
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={isUploading || isSending}
                aria-label="Select image"
                className="shrink-0 rounded-lg p-2 text-muted transition-colors hover:bg-bg hover:text-primary disabled:opacity-50"
              >
                <ImagePlus className="h-5 w-5" />
              </button>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageSelect}
              />

              <input
                type="text"
                value={messageText}
                onChange={(event) => {
    const value = event.target.value;

    setMessageText(value);
    handleTyping(value);
  }}
                placeholder={`Message ${selectedUser.name || ''}...`}
                className="min-w-0 flex-1 rounded-xl border border-border bg-bg/60 px-4 py-2.5 text-sm text-text placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
              />

              {/* Send image button */}
              {selectedImage ? (
                <button
                  type="button"
                  onClick={handleSendImage}
                  disabled={isUploading || !activeConversation}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-surface transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}

                  <span className="hidden sm:inline">
                    {isUploading ? 'Uploading...' : 'Send Image'}
                  </span>
                </button>
              ) : (
                /* Send text button */
                <button
                  type="submit"
                  disabled={
                    !messageText.trim() ||
                    isSending ||
                    !activeConversation
                  }
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-surface transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}

                  <span className="hidden sm:inline">Send</span>
                </button>
              )}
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
