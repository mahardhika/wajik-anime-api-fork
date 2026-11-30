# The api is built here and run from the output, so the image carries
# no typescript and no sources.
FROM node:22-alpine AS builder

WORKDIR /usr/src/app

# The dependencies first, so a change to the source does not install
# them again.
COPY package*.json ./
RUN npm ci

COPY . .

# The build rewrites the path aliases ("@parsers/...") into real
# paths, so the output runs without a resolver.
RUN npm run build


FROM node:22-alpine

WORKDIR /usr/src/app

# The wall of some sites looks at the fingerprint of the TLS
# handshake, and the one of node is asked for a challenge. So curl is
# here, to ask for the pages that the own client is not let in.
RUN apk add --no-cache curl

ENV NODE_ENV=production

COPY --from=builder /usr/src/app/dist ./dist
COPY --from=builder /usr/src/app/package*.json ./

RUN npm ci --omit=dev && npm cache clean --force

EXPOSE 3001

CMD ["node", "dist/index.js"]
