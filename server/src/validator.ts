import { Code, ConnectError } from "@connectrpc/connect";
import { ModifySlamSettingsRequest } from "./gen/SessionService_pb";

const MAX_ALLOWED_PARTICLES = 100;

// Changes settings that are out of range, so that kaly2 always gets valid ones
function validatedSlamSettings({
  numParticles,
  sensorDistVar,
  sensorAngVar
}: Pick<
  ModifySlamSettingsRequest,
  "numParticles" | "sensorDistVar" | "sensorAngVar"
>) {
  // FastSLAM can't work with a variance that's infinite or not a number. The page never sends one
  if (!Number.isFinite(sensorDistVar) || !Number.isFinite(sensorAngVar)) {
    throw new ConnectError("Variances have to be numbers", Code.InvalidArgument);
  }
  return {
    numParticles: Math.max(1, Math.min(MAX_ALLOWED_PARTICLES, numParticles)),
    sensorDistVar: Math.max(0, sensorDistVar),
    sensorAngVar: Math.max(0, sensorAngVar)
  };
}

export default validatedSlamSettings;
