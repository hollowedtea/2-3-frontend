# syntax=docker/dockerfile:1

# Build the React + Vite frontend.
FROM node:22-alpine AS frontend-build
WORKDIR /app/wavecast
COPY wavecast/package.json wavecast/package-lock.json ./
RUN npm ci
COPY wavecast/ ./
RUN npm run build

# Runtime image: Node backend serving the API and the built frontend.
FROM node:22-alpine
WORKDIR /app/backend
COPY backend/server.js backend/auth.js backend/db.js backend/data.db ./
COPY --from=frontend-build /app/wavecast/dist ./public

EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:10000/api/tracks || exit 1

CMD ["node", "server.js"]
