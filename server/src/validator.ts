import { ModifySlamSettingsRequest } from "./gen/SessionService_pb";

const MAX_ALLOWED_PARTICLES = 100;

// Modify incoming settings so that something valid is always sent
function validatedSlamSettings({
  numParticles,
  sensorDistVar,
  sensorAngVar
}: Pick<
  ModifySlamSettingsRequest,
  "numParticles" | "sensorDistVar" | "sensorAngVar"
>) {
  return {
    numParticles: Math.max(1, Math.min(MAX_ALLOWED_PARTICLES, numParticles)),
    sensorDistVar: Math.max(0, sensorDistVar),
    sensorAngVar: Math.max(0, sensorAngVar)
  };
}

export default validatedSlamSettings;
