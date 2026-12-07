FROM node:24.10.0-alpine
WORKDIR /app/services/voicecare-studio
RUN install -d -o node -g node -m 0700 /data /app/voicecare-hotel
COPY --chown=node:node storage/oss.cjs /app/storage/oss.cjs
COPY --chown=node:node services/voicecare-studio/*.cjs ./
COPY --chown=node:node services/voicecare-studio/web ./web
USER node
CMD ["node", "server.cjs"]
