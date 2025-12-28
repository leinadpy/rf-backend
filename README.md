# RF Photography Backend

Backend API para el sistema de gestión de fotografía RF Photography.

## Características

- **Autenticación**: JWT, OAuth (Google, Facebook)
- **Gestión de Usuarios**: Roles (client, admin, super_user)
- **Gestión de Eventos**: Eventos públicos y privados
- **Gestión de Fotos**: Upload, procesamiento, selección
- **Sistema de Órdenes**: Estados, pagos, seguimiento
- **Integración WhatsApp**: Notificaciones automáticas
- **API Documentation**: Swagger UI

## Tecnologías

- NestJS
- TypeORM
- PostgreSQL
- JWT
- Sharp (procesamiento de imágenes)
- Meta WhatsApp Business API

## Instalación

```bash
# Instalar dependencias
pnpm install

# Configurar variables de entorno
cp .env.example .env
# Editar .env con tus configuraciones
```

## Variables de Entorno

Crea un archivo `.env` en la raíz del proyecto con las siguientes variables:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=password
DB_NAME=rf_photography

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRES_IN=1d

# OAuth Configuration
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

FACEBOOK_APP_ID=your-facebook-app-id
FACEBOOK_APP_SECRET=your-facebook-app-secret

# WhatsApp API Configuration
WHATSAPP_TOKEN=your-whatsapp-access-token
WHATSAPP_PHONE_NUMBER_ID=your-phone-number-id

# File Upload Configuration
UPLOAD_DEST=./uploads
MAX_FILE_SIZE=10485760

# Application Configuration
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
```

## Base de Datos

Asegúrate de tener PostgreSQL ejecutándose y crear la base de datos:

```sql
CREATE DATABASE rf_photography;
```

## Ejecutar la aplicación

```bash
# Desarrollo
pnpm run start:dev

# Producción
pnpm run build
pnpm run start:prod
```

## API Documentation

Una vez que la aplicación esté ejecutándose, puedes acceder a la documentación de la API en:

http://localhost:3000/api

## Estructura del Proyecto

```
src/
├── auth/                 # Módulo de autenticación
├── users/                # Gestión de usuarios
├── events/               # Gestión de eventos
├── photos/               # Gestión de fotos
├── orders/               # Sistema de órdenes
├── whatsapp/             # Integración WhatsApp
├── common/               # Utilities compartidas
│   ├── enums/           # Enumeraciones
│   ├── guards/          # Guards de autorización
│   ├── decorators/      # Decoradores personalizados
│   └── services/        # Servicios compartidos
└── main.ts              # Punto de entrada
```

## Endpoints Principales

### Autenticación
- `POST /auth/register` - Registro de usuario
- `POST /auth/login` - Login
- `GET /auth/google` - OAuth Google
- `GET /auth/facebook` - OAuth Facebook

### Usuarios
- `GET /users` - Listar usuarios (admin)
- `GET /users/profile` - Perfil del usuario
- `PATCH /users/:id/role` - Cambiar rol (admin)

### Eventos
- `POST /events` - Crear evento (admin)
- `GET /events` - Listar eventos
- `POST /events/:id/add-client` - Agregar cliente a evento público

### Fotos
- `POST /photos/upload` - Subir fotos (admin)
- `POST /photos/generate-selection-token` - Generar token de selección
- `GET /photos/selection?token=...` - Ver fotos para selección
- `POST /photos/select?token=...` - Seleccionar fotos

### Órdenes
- `GET /orders` - Listar órdenes
- `POST /orders/:id/payment` - Procesar pago
- `PATCH /orders/:id/status` - Actualizar estado

## Configuración OAuth

### Google OAuth
1. Ir a [Google Cloud Console](https://console.cloud.google.com/)
2. Crear un proyecto o seleccionar uno existente
3. Habilitar Google+ API
4. Crear credenciales OAuth 2.0
5. Agregar `http://localhost:3000/auth/google/callback` como URI de redirección

### Facebook OAuth
1. Ir a [Facebook Developers](https://developers.facebook.com/)
2. Crear una aplicación
3. Agregar Facebook Login como producto
4. Configurar URI de redirección: `http://localhost:3000/auth/facebook/callback`

## Configuración WhatsApp Business API

1. Registrarse en [Meta for Developers](https://developers.facebook.com/)
2. Crear una aplicación de WhatsApp Business
3. Obtener el token de acceso y Phone Number ID
4. Configurar webhook (opcional para recibir mensajes)

## Licencia

Este proyecto es privado y propietario.