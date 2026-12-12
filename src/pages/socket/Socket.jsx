
import { useEffect, useState } from "react";
import socket from "../../socket/socket.js";

function Socket() {
    const [connected, setConnected] = useState(false);
    const [message, setMessage] = useState("");
    const [timer, setTimer] = useState(null);

    useEffect(() => {

        const handleConnect = () => {
            setConnected(true);
            console.log("Connected:", socket.id);
        };

        const handleDisconnect = () => {
            setConnected(false);
            console.log("Socket disconnected");
        };

        const handleWelcome = (data) => {
            setMessage(data.message);
            console.log("Server message:", data);
        };

        // Global timer listener
        const handleTimerCount = (seconds) => {
            setTimer(seconds);
            console.log("Global Timer:", seconds);
        };

        socket.on("connect", handleConnect);
        socket.on("disconnect", handleDisconnect);
        socket.on("server:welcome", handleWelcome);
        socket.on("timer:count", handleTimerCount);

        socket.connect();

        return () => {
            socket.off("connect", handleConnect);
            socket.off("disconnect", handleDisconnect);
            socket.off("server:welcome", handleWelcome);
            socket.off("timer:count", handleTimerCount);

            socket.disconnect();
        };

    }, []);

    return (
        <div>

            <p>
                Status: {connected ? "Connected" : "Disconnected"}
            </p>

            <p>{message}</p>

            {timer !== null && (
                <h3>Timer: {timer}s</h3>
            )}

        </div>
    );
}

export default Socket;
