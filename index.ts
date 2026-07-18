import { createServer } from "node:http";
import express from "express"
import "dotenv/config"
import { Server } from "socket.io"
import { publisher, redis, subscriber } from "./redis.js";


async function init() {
    const app = express();
    const httpServer = createServer(app);
    const io = new Server(httpServer)
    const BOX_SIZE = 100;
    const REDIS_KEY = "state-key1"

    app.use(express.static('public'))
    const PORT = process.env.PORT || 3000;


    const existingState = await redis.get(REDIS_KEY);
    if (!existingState) {
        await redis.set(REDIS_KEY, JSON.stringify(Array.from({ length: BOX_SIZE }, () => ({ checked: false }))))
    }
    await subscriber.subscribe('internal-server:change:checkbox')
    subscriber.on('message', async (channel, message) => {
        if (channel === "internal-server:change:checkbox") {
            const { index, checked } = JSON.parse(message);
            const state = await redis.get(REDIS_KEY);
            const newState = JSON.parse(state!);
            newState[index].checked = checked;
            await redis.set(REDIS_KEY, JSON.stringify(newState));
            io.emit("server-test-emit", { index, checked });
        }
    })
    io.on("connection", async (socket) => {
        console.log("socket connected id: ", socket.id)
        socket.emit("server-state-send", JSON.parse((await redis.get(REDIS_KEY))!));

        socket.on("client-change", async ({ index, checked }) => {
            await publisher.publish('internal-server:change:checkbox', JSON.stringify({ index, checked }))
        })
    })

    httpServer.listen(PORT, () => {
        console.log(`Server listening at PORT:${PORT}`)
    })

}

init();
