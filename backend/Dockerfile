# CTTS 后端镜像（多阶段构建，对应课程第 07 课）
#
# 阶段 1 用 maven 镜像编译（体积大但只在构建时存在）
# 阶段 2 只把 jar 拷进 alpine 运行时镜像，构建工具与源码都不进最终镜像
#
# 构建：docker build -t ctts-backend:v1 backend/
# 说明：数据库地址由环境变量注入（见 application.yaml 的 ${DB_HOST:...}），
#       镜像里不含任何环境相关配置

# ---------- 阶段 1：构建 ----------
FROM maven:3.8-openjdk-17 AS builder

WORKDIR /build

# Maven 镜像配置（阿里云）。实测容器内直连 Central 只有 3~7 kB/s，
# 下载依赖阶段能卡十几次分钟，必须换源
COPY settings.xml /build/settings.xml

# 先拷 pom 单独下载依赖：pom 不变时这层命中缓存，改源码不用重下依赖
#
# --mount=type=cache 把本地仓库挂成构建缓存：即使这一层因为 pom 改动失效，
#   已下载的 jar 仍在缓存里，不用重下（实测 go-offline 会重拉整套插件图）
# -Dmaven.wagon.http.retryHandler.count=5：镜像源偶发「响应体被截断」
#   （实测报过 Content-Length 不符），默认不重试会直接让构建失败
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2/repository \
    mvn -s /build/settings.xml -B \
        -Dmaven.wagon.http.retryHandler.count=5 \
        -Dmaven.wagon.httpconnectionManager.ttlSeconds=120 \
        dependency:go-offline

# 再拷源码编译打包（跳过测试：测试是开发期的事，镜像构建只管产物）
COPY src ./src
RUN --mount=type=cache,target=/root/.m2/repository \
    mvn -s /build/settings.xml clean package -DskipTests -B

# ---------- 阶段 2：运行 ----------
FROM eclipse-temurin:17-jre-alpine

# 时区：alpine 默认 UTC，不处理的话接口返回的时间会差 8 小时。
# 装 tzdata → 拷贝时区文件 → 同一层里删掉 tzdata，最终镜像不保留安装包
RUN apk add --no-cache tzdata \
    && cp /usr/share/zoneinfo/Asia/Shanghai /etc/localtime \
    && echo "Asia/Shanghai" > /etc/timezone \
    && apk del tzdata

WORKDIR /app

# 只拷胖 jar（repackage 后 .jar.original 不会被 *.jar 匹配到）
COPY --from=builder /build/target/*.jar /app/app.jar

# 非 root 运行（安全加固）
RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
    && chown -R appuser:appgroup /app
USER appuser

ENV TZ=Asia/Shanghai \
    JAVA_OPTS="-Xms256m -Xmx512m"

EXPOSE 8080

# sh -c 是为了让 $JAVA_OPTS 展开；exec 让 java 成为 1 号进程，能正确收到 SIGTERM
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
