import http from "http";
import http2 from "http2";
import { AddressInfo } from "net";
import path from "path";
import express from "express";
import compression from "compression";
import expressSession from "express-session";
import sessionFileStore from "session-file-store";
import { expressConnectMiddleware } from "@connectrpc/connect-express";

import mediatePagesWithKaly2 from "./mediator";

const DEFAULT_PORT = 3000;
// When set, only requests carrying this key (added by the Cloudflare Worker) get through
const SITE_KEY = process.env.SITE_KEY;
// Cloud Run only tells the server that a page was closed when they speak HTTP/2. Browsers only speak
// it with https, so without Cloud Run in between it's HTTP/1
const HTTP2 = process.env.HTTP2 === "true";

run();

function run() {
  const SessionStore = sessionFileStore(expressSession);

  const session = expressSession({
    store: new SessionStore({
      path: __dirname + "/tmp/sessions"
    }),
    secret: process.env.SES_SECRET || "devSecret",
    // Nothing uses sessions yet. Visitors only get one, and its cookie, once something is stored in it
    saveUninitialized: false,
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

  app.use(session);
  app.use(
    expressConnectMiddleware({
      routes: mediatePagesWithKaly2(process.env.KALY2_SERVICE_NAME),
      // Browsers can only speak gRPC-Web. Connect is another protocol of the same library
      connect: false,
      grpc: false,
      // A page's messages are much smaller. This also counts for compressed ones, once they're unpacked
      readMaxBytes: 1024
    })
  );

  if (HTTP2) {
    // Express expects HTTP/1 requests unless it's told otherwise
    Object.setPrototypeOf(express.request, http2.Http2ServerRequest.prototype);
    Object.setPrototypeOf(express.response, http2.Http2ServerResponse.prototype);
  }
  const server = HTTP2 ? http2.createServer(app as any) : http.createServer(app);
  server.listen(process.env.PORT || DEFAULT_PORT, () => {
    console.log("Express server listening on port " + (server.address() as AddressInfo).port);
  });
}

function shouldCompress(req: express.Request, res: express.Response): boolean {
  return req.headers["x-no-compression"] ? false : compression.filter(req, res);
}
