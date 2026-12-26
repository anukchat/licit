FROM node:22-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates chromium curl fonts-liberation \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g @earendil-works/pi-env@1.11.0 agent-browser@0.45.1 cloakbrowser@0.8.1 @llamaindex/liteparse@2.26.0 \
  && ln -s "$(npm root -g)/@earendil-works/pi-env/bin/pi-env-linux-$(node -p process.arch)/pi-env" /usr/local/bin/pi-env
COPY --chmod=755 lecit-browser /usr/local/bin/lecit-browser
ENV AGENT_BROWSER_EXECUTABLE_PATH=/usr/local/bin/lecit-browser \
    AGENT_BROWSER_ARGS=--no-sandbox
RUN mkdir /workspace && chown node /workspace
USER node
WORKDIR /workspace
CMD ["sleep", "infinity"]
