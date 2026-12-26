FROM node:22.16.0-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /lab/experiments
RUN chown node:node /lab/experiments
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN git config --global url."https://github.com/".insteadOf ssh://git@github.com/ && \
    npm ci --ignore-scripts --no-audit --no-fund && \
    npm_config_jobs=2 npm rebuild isolated-vm @screeps/driver && \
    NODE_OPTIONS=--openssl-legacy-provider npm rebuild screeps
COPY --chown=node:node v8/world.cjs v8/
COPY --chown=node:node v9/ai/ v9/ai/
COPY --chown=node:node v9/bench.cjs v9/grid.cjs v9/cases.cjs v9/seeds.json v9/
COPY --chown=node:node economy/plan.cjs economy/runner.cjs economy/routes.cjs economy/decision.js economy/
COPY --chown=node:node v10/*.js v10/*.cjs v10/replay.html v10/
RUN node v10/compat.cjs && node --test v10/test.cjs v10/duel.test.cjs && mkdir -p v10/runs
ENTRYPOINT ["node","v10/run.cjs"]
CMD ["both","41019-open","70000","27858"]
