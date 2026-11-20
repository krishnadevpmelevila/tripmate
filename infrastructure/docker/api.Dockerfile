# syntax=docker/dockerfile:1
# TripMate API image (also runs the worker in later phases). Build from the repository root:
#   docker build -f infrastructure/docker/api.Dockerfile -t tripmate-api .

FROM node:22-alpine AS base
WORKDIR /repo
# npm 10 has a peer-resolution bug with this lockfile; the repo pins npm 11 (see package.json "packageManager").
RUN npm install -g npm@11.21.3

# ── Install every workspace manifest so the lockfile resolves, but only API deps are installed.
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/types/package.json packages/types/
COPY packages/validation/package.json packages/validation/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
COPY services/api/package.json services/api/
COPY apps/mobile/package.json apps/mobile/
COPY apps/admin/package.json apps/admin/
COPY apps/website/package.json apps/website/
RUN npm ci -w @tripmate/api -w @tripmate/types -w @tripmate/validation -w @tripmate/shared --include-workspace-root

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/types packages/types
COPY packages/validation packages/validation
COPY packages/shared packages/shared
COPY services/api services/api
RUN npx tsc -b packages/types packages/validation packages/shared \
 && npm run build -w @tripmate/api

FROM deps AS prod-deps
RUN npm ci --omit=dev -w @tripmate/api -w @tripmate/types -w @tripmate/validation -w @tripmate/shared --include-workspace-root

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=prod-deps /repo/node_modules node_modules
COPY --from=build /repo/package.json ./
COPY --from=build /repo/packages/types/package.json packages/types/
COPY --from=build /repo/packages/types/dist packages/types/dist
COPY --from=build /repo/packages/validation/package.json packages/validation/
COPY --from=build /repo/packages/validation/dist packages/validation/dist
COPY --from=build /repo/packages/shared/package.json packages/shared/
COPY --from=build /repo/packages/shared/dist packages/shared/dist
COPY --from=build /repo/services/api/package.json services/api/
COPY --from=build /repo/services/api/dist services/api/dist
WORKDIR /repo/services/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health/live || exit 1
CMD ["node", "dist/main.js"]

# Migration job image: same build stage, which includes the Prisma CLI.
#   docker build --target migrate …  &&  docker run … (runs prisma migrate deploy)
FROM build AS migrate
WORKDIR /repo/services/api
CMD ["npx", "prisma", "migrate", "deploy"]
