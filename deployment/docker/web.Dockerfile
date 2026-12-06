# syntax=docker/dockerfile:1
# Web image: the static export of apps/web served by unprivileged nginx. The
# site is client-side rendered, so there is no Node process at runtime.
# CI builds it for linux/arm64.
#
# Build from the repo root:
#   docker build -f deployment/docker/web.Dockerfile -t asklog-lms-web .

FROM node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
ENV CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable pnpm
WORKDIR /repo

# Same caching as api.Dockerfile: fetch from the lockfile, then build offline.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm fetch --ignore-scripts

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --offline --filter @asklog-lms/web... \
 && pnpm --filter @asklog-lms/web... build \
 && test -f apps/web/out/index.html

# Runs as uid 101 on port 8080; writes only to /tmp (an emptyDir in Kubernetes).
FROM nginxinc/nginx-unprivileged:1.30-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
LABEL org.opencontainers.image.source=https://github.com/SubhamJaguri/asklog-lms
COPY deployment/docker/web.nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/out /usr/share/nginx/html
EXPOSE 8080
