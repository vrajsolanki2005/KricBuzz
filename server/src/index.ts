import { createServer } from "http";
import { app } from "./app";
import { env } from "./env";
import { attachWebSocket } from "./ws";

const server = createServer(app);
attachWebSocket(server);

server.listen(env.PORT, () => {
  console.log(`server listening on ${env.PORT}`);
});
