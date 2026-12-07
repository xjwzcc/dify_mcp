FROM node:24.10.0-alpine
WORKDIR /app
RUN install -d -o node -g node -m 0700 /data /app/voicecare-hotel
COPY --chown=node:node server.cjs hotel-library.cjs draft-editor.cjs ./
COPY --chown=node:node web ./web
USER node
CMD ["node", "server.cjs"]
