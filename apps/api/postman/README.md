# SalesNest Postman Collection

Import these files into [Postman](https://www.postman.com/downloads/) to test the API with organized folders and sample payloads.

## Import

1. Open Postman → **Import**
2. Select both files:
   - `SalesNest.postman_collection.json`
   - `SalesNest.postman_environment.json`
3. Choose environment **SalesNest Local** (top-right dropdown)
4. Run **Authentication → Sign In** first — it saves `accessToken` automatically
5. Other requests use Bearer auth from that token

## Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `baseUrl` | `http://localhost:8000` | API root |
| `accessToken` | *(empty)* | Set by Sign In test script |
| `sessionId` | *(empty)* | Set manually after creating a training session |
| `personaId` | *(empty)* | Set manually from List Personas response |
| `moduleId` | *(empty)* | Set manually for Hatch Learning module requests |

## Tips

- Use **Swagger** for discovery: http://localhost:8000/docs
- Webhook endpoints under **Webhooks** do not require auth (dev only)
- Change `baseUrl` in the environment for staging/production
