import IORedis from "ioredis";
import { getRedisUrl } from "../config";

export function createRedisConnection() {
  return new IORedis(getRedisUrl(), { maxRetriesPerRequest: null });
}
