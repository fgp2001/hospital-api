
FROM node:24-bookworm-slim

# Carpeta de trabajo dentro del contenedor
WORKDIR /app

# Información incorporada al construir la imagen
ARG APP_VERSION=dev
ARG GIT_SHA=local

LABEL org.opencontainers.image.revision="${GIT_SHA}"
LABEL org.opencontainers.image.version="${APP_VERSION}"

# Configuración predeterminada
ENV NODE_ENV=production
ENV PORT=3000
ENV APP_VERSION=${APP_VERSION}

# Copiar primero los archivos de dependencias
COPY package.json package-lock.json ./

# Instalar únicamente dependencias de producción
RUN npm ci --omit=dev

# Copiar los archivos necesarios para ejecutar la API
COPY --chown=node:node src ./src
COPY --chown=node:node docs ./docs
COPY --chown=node:node scripts ./scripts

# No ejecutar Node como root
USER node

# Puerto predeterminado del contenedor
EXPOSE 3000

# Iniciar la aplicación
CMD ["npm", "start"]
