export interface KVLike {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
}

export interface WorkerEnv {
  TELEMETRY_CACHE?: KVLike;
  NASA_FIRMS_KEY?: string;
  CORS_ORIGIN?: string;
}
