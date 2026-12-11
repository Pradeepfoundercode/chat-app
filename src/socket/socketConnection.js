
import socket from "./socket";

export const connectSocket = (accessToken) => {
    if (!accessToken) {
        console.log("Access token missing");
        return;
    }

    // Set access token before connecting
    socket.auth = {
        token: accessToken
    };

    if (!socket.connected) {
        socket.connect();
    }
};

export const disconnectSocket = () => {
    if (socket.connected) {
        socket.disconnect();
    }
};
