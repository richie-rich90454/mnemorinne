# Standard pure-Go dist server image for Lost Realms: Wildsong.
# Builds the existing Vite dist/ and serves it with the stdlib-only Go server
# (`go build .`), plus /api/v1 leaderboard/trial endpoints. For the Wails
# server-mode image see build/docker/Dockerfile.server.

FROM node:24-alpine AS web
RUN corepack enable
WORKDIR /src
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM golang:1.26-alpine AS server
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/dist ./dist
RUN CGO_ENABLED=0 go build -trimpath -buildvcs=false -ldflags="-s -w" -o /out/lostrealms-server .

FROM gcr.io/distroless/static-debian12
COPY --from=server /out/lostrealms-server /server
COPY --from=server /src/dist /dist
ENV PORT=6008
ENV DIST_DIR=/dist
ENV LEADERBOARD_PATH=/data/leaderboard.json
EXPOSE 6008
ENTRYPOINT ["/server"]
