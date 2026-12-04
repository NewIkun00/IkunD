# Build artifacts with: node deploy/build.mjs
FROM node:26-trixie-slim@sha256:e6bedef217677b276c591795e169840edd9096dbf13f29df8ef8d1856b8820bc
ENV NODE_ENV=production OPENPENCIL_CLOUD_SITE_DIR=/app/site HOST=0.0.0.0 PORT=8787
WORKDIR /app
COPY packages/cloud/dist-standalone/ ./
COPY dist-cloud/ ./site/
COPY packages/cloud/LICENSE packages/cloud/NOTICE ./
USER node
EXPOSE 8787
HEALTHCHECK --interval=10s --timeout=3s --start-period=40s CMD ["node", "-e", "fetch('http://127.0.0.1:8787/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.mjs"]
