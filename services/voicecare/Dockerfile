FROM node:24.10.0-alpine
WORKDIR /app
RUN install -d -o node -g node -m 0700 /data
COPY --chown=node:node server.cjs store.cjs ./
USER node
ENV VOICECARE_HOST=0.0.0.0 VOICECARE_DB=/data/voicecare.sqlite
CMD ["node", "server.cjs"]
