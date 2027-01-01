import { randomBytes } from "crypto";
import { PassThrough, pipeline } from "stream";
import { MessageInitShape } from "@bufbuild/protobuf";
import {
  Code,
  ConnectError,
  ConnectRouter,
  createClient
} from "@connectrpc/connect";
import { createGrpcTransport } from "@connectrpc/connect-node";

import { ControlRequestSchema, SessionService } from "./gen/SessionService_pb";
import validatedSlamSettings from "./validator";

const DEFAULT_ADDR = "http://localhost:50051";
const KALY2_SERVICE_ADDR = kaly2ServiceName =>
  `http://${kaly2ServiceName}:50051`;
const KALY_PING_INTERVAL_MS = 15000;
const PAGE_KEEP_ALIVE_MS = 30000;
// kaly2's address has many IP addresses, and Node tries them one at a time. Its own 500 ms for each
// can be too short on a server that has just started
const KALY_ADDRESS_ATTEMPT_TIMEOUT_MS = 2000;
// Visitors are told apart by their IP address. A few people can share one, for example at home
const MAX_ROBOTS_PER_VISITOR = 10;

type Request = MessageInitShape<typeof ControlRequestSchema>["request"];

// Answers the pages' calls. Each page gets a stream of its robot's steps, and changes its robot with
// separate calls. They all go to kaly2 on one stream, which stays with the kaly2 server that has the robot
function mediatePagesWithKaly2(kaly2ServiceDNSName?: string) {
  const kaly2 = createClient(
    SessionService,
    createGrpcTransport({
      baseUrl: getKaly2ServiceAddr(kaly2ServiceDNSName),
      pingIntervalMs: KALY_PING_INTERVAL_MS,
      // Node's types leave this connection setting out
      nodeOptions: { autoSelectFamilyAttemptTimeout: KALY_ADDRESS_ATTEMPT_TIMEOUT_MS } as object
    })
  );
  const robots = new Map<bigint, PassThrough>();
  const robotsPerVisitor = new Map<string, number>();

  function send(robotSessionId: bigint, request: Request) {
    const toKaly2 = robots.get(robotSessionId);
    if (!toKaly2) {
      throw new ConnectError("This robot isn't running here", Code.NotFound);
    }
    toKaly2.write({ request });
  }

  return (router: ConnectRouter) =>
    router.service(SessionService, {
      async *subscribeNew(subscribeNew, { signal, requestHeader }) {
        // Cloudflare puts the visitor's IP address in the header cf-connecting-ip. Without Cloudflare,
        // like on a developer's computer, the header is missing and there's no limit
        const visitor = requestHeader.get("cf-connecting-ip") ?? "";
        const running = robotsPerVisitor.get(visitor) ?? 0;
        if (visitor && running >= MAX_ROBOTS_PER_VISITOR) {
          throw new ConnectError("Too many robots at once", Code.ResourceExhausted);
        }
        robotsPerVisitor.set(visitor, running + 1);

        // Not kaly2's number, because every kaly2 server counts from 1
        const robotSessionId = randomBytes(8).readBigUInt64BE() >> 1n;
        const toKaly2 = new PassThrough({ objectMode: true });
        const toPage = new PassThrough({ objectMode: true });
        // Cloudflare closes streams that are quiet for 2 minutes, like a paused robot's. And it only
        // notices that a page is gone when there's something to send
        const keepAlive = setInterval(
          () => toPage.write({}),
          PAGE_KEEP_ALIVE_MS
        );
        const letGo = () => {
          // letGo can run twice for one robot: when its page leaves, and when its stream ends
          if (!robots.delete(robotSessionId)) return;
          clearInterval(keepAlive);
          const left = robotsPerVisitor.get(visitor) - 1;
          left > 0 ? robotsPerVisitor.set(visitor, left) : robotsPerVisitor.delete(visitor);
          toKaly2.end();
        };
        // The code below stops where it is when the page leaves, so its finally isn't enough
        signal.addEventListener("abort", letGo);

        robots.set(robotSessionId, toKaly2);
        send(robotSessionId, { case: "subscribeNew", value: subscribeNew });
        try {
          // Ends or fails toPage when kaly2 does
          pipeline(kaly2.control(toKaly2, { signal }), toPage, () => {});
          for await (const response of toPage) {
            yield { ...response, robotSessionId };
          }
        } catch (error) {
          if (!signal.aborted) {
            console.log("Error encountered in connection to kaly2: ", error);
          }
          throw new ConnectError("Lost the connection to kaly2", Code.Unavailable);
        } finally {
          letGo();
        }
      },

      modifySlamSettings(settings) {
        send(settings.robotSessionId, {
          case: "modifySlamSettings",
          value: validatedSlamSettings(settings)
        });
        return {};
      },

      modifySessionSettings({ robotSessionId, shouldRun }) {
        send(robotSessionId, {
          case: "modifySessionSettings",
          value: { shouldRun }
        });
        return {};
      }
    });
}

function getKaly2ServiceAddr(serviceDNSName?: string): string {
  // A full address, e.g. kaly2's Cloud Run URL, takes precedence
  const serviceAddr = process.env.KALY2_ADDR
    ? process.env.KALY2_ADDR
    : !!serviceDNSName
    ? KALY2_SERVICE_ADDR(serviceDNSName)
    : DEFAULT_ADDR;
  console.log("Using kaly2 server address: ", serviceAddr);
  return serviceAddr;
}

export default mediatePagesWithKaly2;
