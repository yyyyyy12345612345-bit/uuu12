# Yaqeen Live Studio
FROM node:20-bookworm-slim

# ffmpeg (RTMP/FLV/tee included) + tini to reap ffmpeg child processes properly
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# No npm dependencies (pure Node), so no npm install step
COPY --chown=node:node . .

# Run as non-root (uid 1000 also matches Hugging Face Spaces)
USER node

ENV PORT=7860 \
    NODE_ENV=production

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["tini", "--"]
CMD ["node", "server.mjs"]
