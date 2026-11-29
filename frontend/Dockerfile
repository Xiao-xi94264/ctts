# CTTS 前端镜像（多阶段构建）
#
# 阶段 1 用 Node 镜像编译 dist（构建工具只在构建时存在）
# 阶段 2 把 dist 拷进 nginx:alpine，只留静态文件 + 反代配置
#
# 构建：docker build -t ctts-frontend:v1 frontend/

# ---------- 阶段 1：构建 ----------
# Node 版本必须与开发机一致（本机 v22.x）：motion-v 依赖的 @vueuse/core@15
# 声明了 engines.node >= 22，用 node:20 构建会一路刷 EBADENGINE 警告
FROM node:22-alpine AS builder

WORKDIR /build

# 先拷依赖清单单独装包：package*.json 不变时这层命中缓存
COPY package.json package-lock.json ./
# 换国内 npm 镜像：只在镜像构建内生效，不动开发者本机的 npm 配置。
# 用 --registry 而不是 .npmrc，避免把「中国镜像」写进仓库影响别人
# --fetch-retries：镜像源偶发超时，默认 2 次太少，构建会直接断
RUN --mount=type=cache,target=/root/.npm \
    npm ci --registry=https://registry.npmmirror.com \
           --fetch-retries=5 --fetch-retry-maxtimeout=120000

# 再拷源码构建。注意 build 脚本是 vue-tsc -b && vite build，
# 类型错误会直接让镜像构建失败——这是好事，坏代码进不了镜像
COPY . .
RUN npm run build

# ---------- 阶段 2：运行 ----------
FROM nginx:alpine

# 反代与 history 回退配置（关键：proxy_pass 不带末尾斜杠，见文件内注释）
COPY nginx.docker.conf /etc/nginx/conf.d/default.conf

# 静态产物
COPY --from=builder /build/dist /usr/share/nginx/html

EXPOSE 80
