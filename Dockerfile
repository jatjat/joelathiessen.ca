FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 as base

# Node's images stopped including Yarn
FROM base as yarn
ADD --checksum=sha256:c17d3797fb9a9115bf375e31bfd30058cac6bc9c3b8807a3d8cb2094794b51ca \
  https://registry.npmjs.org/yarn/-/yarn-1.22.22.tgz /tmp/yarn.tgz
RUN npm install --global --offline /tmp/yarn.tgz

# Create small node_modules for Node server
FROM yarn as server-prod-deps
WORKDIR /app/server
COPY server/package.json .
COPY server/yarn.lock .
RUN yarn --production --frozen-lockfile

# Create Node server bundle
FROM server-prod-deps as server
WORKDIR /app/server
RUN yarn --frozen-lockfile
COPY server/vite.config.mjs .
COPY server/tsconfig.json .
COPY server/src ./src
RUN yarn build

# Create React web app bundles
FROM yarn as webapp
WORKDIR /app/webapp
COPY webapp/package.json .
COPY webapp/yarn.lock .
RUN yarn --frozen-lockfile
COPY webapp/vite.config.mjs .
COPY webapp/tsconfig.json .
COPY webapp/index.html .
COPY webapp/css ./css
COPY webapp/src ./src
RUN yarn build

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
