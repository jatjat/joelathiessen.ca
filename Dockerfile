FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 as base

# pnpm is a separate program for each kind of CPU. The same version as in package.json
FROM base as pnpm-amd64
ADD --checksum=sha256:d8fec2af95ae9f3a63b56e402341e490982666ce7692d221f2d51e7fc0b3a361 \
  https://registry.npmjs.org/@pnpm/exe.linux-x64-musl/-/exe.linux-x64-musl-12.31.0.tgz /tmp/pnpm.tgz

FROM base as pnpm-arm64
ADD --checksum=sha256:27c2f0cb28eba81cacb4213dea67773ca521222405e76b355bdd779133f549e7 \
  https://registry.npmjs.org/@pnpm/exe.linux-arm64-musl/-/exe.linux-arm64-musl-12.31.0.tgz /tmp/pnpm.tgz

FROM pnpm-${TARGETARCH} as pnpm
RUN tar -xzf /tmp/pnpm.tgz -C /usr/local/bin --strip-components=1 package/pnpm

# Create small node_modules for Node server
FROM pnpm as server-prod-deps
WORKDIR /app/server
COPY server/package.json server/pnpm-lock.yaml server/pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

# Create Node server bundle
FROM server-prod-deps as server
WORKDIR /app/server
RUN pnpm install --frozen-lockfile
COPY server/vite.config.mjs .
COPY server/tsconfig.json .
COPY server/src ./src
RUN pnpm build

# Create React web app bundles
FROM pnpm as webapp
WORKDIR /app/webapp
COPY webapp/package.json webapp/pnpm-lock.yaml webapp/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY webapp/vite.config.mjs .
COPY webapp/tsconfig.json .
COPY webapp/index.html .
COPY webapp/css ./css
COPY webapp/src ./src
RUN pnpm build

# Combine node_modules and bundles
FROM base as release
WORKDIR /app/server
COPY server/img ./img
COPY server/public ./public
COPY server/package.json .
COPY --from=server-prod-deps /app/server/node_modules ./node_modules
COPY --from=server /app/server/dist ./dist
COPY --from=webapp /app/webapp/dist ./dist
EXPOSE 3000
CMD [ "node", "dist/server.bundle.js" ]
