FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.mjs family.mjs ./
COPY public ./public
ENV NODE_ENV=production PORT=3218 DATA_DIR=/app/data
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 3218
CMD ["node", "server.mjs"]
