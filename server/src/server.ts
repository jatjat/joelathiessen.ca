import { AddressInfo } from "net";
import path from "path";
import express from "express";
import compression from "compression";
import expressSession from "express-session";
import sessionFileStore from "session-file-store";
import { Server, Socket } from "socket.io";

import mediateClientSocketWithKaly2 from "./mediator";

const DEFAULT_PORT = 3000;
// When set, only requests carrying this key (added by the Cloudflare Worker) get through
const SITE_KEY = process.env.SITE_KEY;

run();

function run() {
  const SessionStore = sessionFileStore(expressSession);

  const session = expressSession({
    store: new SessionStore({
      path: __dirname + "/tmp/sessions"
    }),
    secret: process.env.SES_SECRET || "devSecret",
    saveUninitialized: true,
    resave: true
  });

  const app = express();

  app.use(
    compression({
      filter: shouldCompress
    })
  );

  if (SITE_KEY) {
    app.use((req, res, next) => {
      req.get("x-site-key") === SITE_KEY ? next() : res.sendStatus(404);
    });
  }

  console.log(__dirname);
  app.use("/img", express.static(path.join(__dirname, "../img/")));
  app.use("/public", express.static(path.join(__dirname, "../public/")));
  app.use("/", express.static(path.join(__dirname, "../dist/")));

  const server = app.listen(process.env.PORT || DEFAULT_PORT, () => {
    console.log("Express server listening on port " + (server.address() as AddressInfo).port);
  });

  const io = new Server(server, {
    // Pages that were open before the site moved to socket.io 4 can still connect
    allowEIO3: true,
    allowRequest: (req, callback) => {
      callback(null, !SITE_KEY || req.headers["x-site-key"] === SITE_KEY);
    }
  });
  io.use((socket, next) => session(socket.request as express.Request, {} as express.Response, next as express.NextFunction));
  io.on("connection", onClientConnection);
}

function shouldCompress(req: express.Request, res: express.Response): boolean {
  return req.headers["x-no-compression"] ? false : compression.filter(req, res);
}

function onClientConnection(clientSocket: Socket) {
  mediateClientSocketWithKaly2(clientSocket, process.env.KALY2_SERVICE_NAME);
}
