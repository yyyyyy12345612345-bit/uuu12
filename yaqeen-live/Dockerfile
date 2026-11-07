# Dockerfile for Yaqeen Live Studio
FROM node:20-bookworm-slim

# Install system dependencies & full FFmpeg with RTMP/FLV/tee support
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    fonts-noto-arabic \
    fonts-amiri \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy application files
COPY package.json ./
RUN npm install --production

COPY . .

# Set permissions
RUN chmod -R 777 /app

ENV PORT=7860
ENV NODE_ENV=production

EXPOSE 7860

CMD ["node", "server.mjs"]

