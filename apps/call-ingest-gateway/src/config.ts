export const config = {
  port: Number(process.env.PORT || 8090),
  apiBaseUrl: process.env.SALESNEST_API_URL || 'http://localhost:8000',
  ingestSecret: process.env.CALL_INGEST_GATEWAY_SECRET || 'dev-ingest-secret',
}
